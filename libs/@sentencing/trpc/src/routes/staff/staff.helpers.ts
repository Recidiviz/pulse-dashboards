// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.
// =============================================================================

import { TRPCError } from "@trpc/server";

import { Prisma, PrismaClient } from "~@sentencing/prisma/client";

/**
 * Returns "You" if the assignee is the logged-in user, otherwise their full name.
 * e.g. resolveAssignedTo("abc", "abc", "Smith, John") → "You"
 * e.g. resolveAssignedTo("abc", "xyz", "Smith, John") → "Smith, John"
 */
export function resolveAssignedTo(
  assigneePseudonymizedId: string | undefined,
  loggedInPseudonymizedId: string | undefined,
  fullName: string | null | undefined,
): string | null | undefined {
  return assigneePseudonymizedId === loggedInPseudonymizedId ? "You" : fullName;
}

/**
 * Fetches a staff member by their pseudonymized ID.
 * @throws TRPCError with NOT_FOUND code if staff doesn't exist
 */
export async function fetchStaffById(
  prisma: PrismaClient,
  pseudonymizedId: string,
) {
  const staff = await prisma.staff.findUnique({
    where: { pseudonymizedId },
    select: {
      externalId: true,
      pseudonymizedId: true,
      fullName: true,
      email: true,
      stateCode: true,
      hasLoggedIn: true,
      supervisorId: true,
      supervisesAll: true,
      districtId: true,
      officeAddress: true,
      officePhoneNumber: true,
      _count: {
        select: { directReports: true },
      },
    },
  });

  if (!staff) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Staff with that id was not found",
    });
  }

  return staff;
}

/**
 * Fetches the pseudonymized IDs of all direct reports for a supervisor.
 */
export async function getDirectReportIds(
  prisma: PrismaClient,
  supervisorExternalId: string,
): Promise<string[]> {
  const reports = await prisma.staff.findMany({
    where: { supervisorId: supervisorExternalId },
    select: { pseudonymizedId: true },
  });

  return reports.map((r) => r.pseudonymizedId);
}

export type StaffInfo = Awaited<ReturnType<typeof fetchStaffById>>;

/**
 * Returns the caller's Staff row, or undefined when there's no
 * staffPseudonymizedId (e.g. Recidiviz internal users).
 * @throws TRPCError with NOT_FOUND code if staffPseudonymizedId has no Staff row
 */
export async function fetchCallerStaff(
  prisma: PrismaClient,
  staffPseudonymizedId: string | undefined,
): Promise<StaffInfo | undefined> {
  return staffPseudonymizedId
    ? fetchStaffById(prisma, staffPseudonymizedId)
    : undefined;
}

/**
 * Builds a Prisma filter for fetching cases based on supervisor status.
 * - Org-wide supervisors see all cases in the state
 * - Regular supervisors see their direct reports' cases + their own
 * - Regular staff see only their own cases
 */
export async function buildStaffCaseFilter(
  prisma: PrismaClient,
  staff: StaffInfo,
): Promise<Prisma.CaseWhereInput["staff"]> {
  // TODO(#11462): Replace DB supervisesAll flag with route permission check
  if (staff.supervisesAll) {
    return { stateCode: staff.stateCode };
  }

  if (staff._count.directReports === 0) {
    return { pseudonymizedId: staff.pseudonymizedId };
  }

  const directReportIds = await getDirectReportIds(prisma, staff.externalId);
  return {
    pseudonymizedId: { in: [...directReportIds, staff.pseudonymizedId] },
  };
}

/**
 * Fetches all cases for the given staff filter.
 */
export async function fetchCasesForStaff(
  prisma: PrismaClient,
  staffFilter: Prisma.CaseWhereInput["staff"],
) {
  return prisma.case.findMany({
    where: { staff: staffFilter },
    select: {
      id: true,
      externalId: true,
      dueDate: true,
      customDueDate: true,
      reportType: true,
      status: true,
      isCancelled: true,
      staff: {
        select: {
          pseudonymizedId: true,
          fullName: true,
        },
      },
      client: {
        select: {
          externalId: true,
          fullName: true,
        },
      },
      offense: {
        select: {
          name: true,
        },
      },
    },
  });
}

export type CaseFromDb = Awaited<ReturnType<typeof fetchCasesForStaff>>[number];

/**
 * Transforms a case from the database format to the response format.
 * - Uses customDueDate if available, otherwise dueDate
 * - Shows assignedTo name for supervisor viewing team cases, "You" for own cases
 * - Omits staff metadata (only returns computed assignedTo field)
 */
export function transformCaseForResponse(
  caseRecord: CaseFromDb,
  loggedInStaffPseudonymizedId: string,
) {
  const { staff, offense, ...rest } = caseRecord;

  return {
    ...rest,
    offense: offense?.name,
    dueDate: caseRecord.customDueDate ?? caseRecord.dueDate,
    assignedTo: resolveAssignedTo(
      staff?.pseudonymizedId,
      loggedInStaffPseudonymizedId,
      staff?.fullName,
    ),
  };
}

/**
 * Returns the district staff supervises: their own district when they have
 * direct reports, or null when they have no direct reports or no district.
 * District supervisors can access, and sign as supervisor on, every SAR
 * assigned to a PO in that district.
 */
export function supervisedDistrictId(
  staff: Pick<StaffInfo, "_count" | "districtId">,
): string | null {
  return staff._count.directReports > 0 ? staff.districtId : null;
}

/**
 * Removes sensitive fields from staff data before returning to client.
 */
export function sanitizeStaffForResponse(staff: StaffInfo) {
  const { externalId, _count, ...rest } = staff;
  void externalId; // Intentionally unused for security
  return {
    ...rest,
    isSupervisor: _count.directReports > 0 || !!rest.supervisesAll,
    supervisedDistrictId: supervisedDistrictId(staff),
  };
}

/**
 * SAR access scope, broadest to narrowest: org-wide, district, or self.
 * Shared by `buildSARStaffFilter` (query-time) and `canAccessSARAssignee`
 * (per-row) so the two stay in sync.
 * e.g. org-wide supervisor → { kind: "orgWide" }
 * e.g. district supervisor → { kind: "district", districtId: "cmlspocl3..." }
 * e.g. individual PO      → { kind: "self", pseudonymizedId: "abc123" }
 */
function resolveSARStaffScope(
  staff: StaffInfo,
):
  | { kind: "orgWide" }
  | { kind: "district"; districtId: string }
  | { kind: "self"; pseudonymizedId: string } {
  if (staff.supervisesAll) {
    return { kind: "orgWide" };
  }

  const districtId = supervisedDistrictId(staff);
  if (districtId) {
    return { kind: "district", districtId };
  }

  return { kind: "self", pseudonymizedId: staff.pseudonymizedId };
}

/**
 * Builds a Prisma staff filter for SAR supervisor scoping.
 * Uses district-based scoping (rather than direct-report IDs like buildStaffCaseFilter)
 * because SAR supervisors manage all POs in their district, not just direct reports.
 * e.g. org-wide supervisor → { stateCode: "US_MO" }
 * e.g. district supervisor → { districtId: "cmlspocl300000bs6d9orxdm6" }
 * e.g. individual PO      → { pseudonymizedId: "abc123" }
 */
export function buildSARStaffFilter(
  staff: StaffInfo,
): Prisma.SentencingAssessmentReportWhereInput["staff"] {
  const scope = resolveSARStaffScope(staff);
  switch (scope.kind) {
    case "orgWide":
      return { stateCode: staff.stateCode };
    case "district":
      return { districtId: scope.districtId };
    case "self":
      return { pseudonymizedId: scope.pseudonymizedId };
  }
}

/**
 * Whether `requestingStaff` is `sarStaff`'s assignee or their district/org-wide
 * supervisor (see `resolveSARStaffScope`). For per-row checks against
 * already-fetched data, where `buildSARStaffFilter`'s Prisma filter doesn't apply.
 * e.g. requestingStaff is the assignee → true
 * e.g. requestingStaff is an unrelated PO → false
 */
export function canAccessSARAssignee(
  requestingStaff: StaffInfo,
  sarStaff: { pseudonymizedId: string; districtId: string | null } | null,
): boolean {
  if (!sarStaff) return false;

  const scope = resolveSARStaffScope(requestingStaff);
  switch (scope.kind) {
    case "orgWide":
      return true;
    case "district":
      return sarStaff.districtId === scope.districtId;
    case "self":
      return sarStaff.pseudonymizedId === scope.pseudonymizedId;
  }
}

/**
 * The SAR access filter for a caller whose Staff row is already loaded; see
 * sarAccessFilter. Undefined
 * staff (an internal user) gets an empty object, so the query is unrestricted.
 */
export function sarStaffAccessFilter(
  staff: StaffInfo | undefined,
): Prisma.SentencingAssessmentReportWhereInput {
  return staff ? { staff: buildSARStaffFilter(staff) } : {};
}

/**
 * Builds a Prisma `where` fragment that restricts a SAR query to the requesting
 * staff member, respecting supervisor scoping (district or org-wide).
 * When staffPseudonymizedId is undefined (e.g. Recidiviz internal users), returns
 * an empty object so the query is unrestricted.
 * Doesn't check whether the SAR is locked -- edits must also go through
 * `sar.router.ts`'s assertSAREditable/assertEditable.
 * Not used by `sar.router.ts`'s `getSARsByClient` — see that procedure's comment
 * for why it intentionally skips PSI-officer scoping.
 */
export async function sarAccessFilter(
  prisma: PrismaClient,
  staffPseudonymizedId: string | undefined,
): Promise<Prisma.SentencingAssessmentReportWhereInput> {
  return sarStaffAccessFilter(
    await fetchCallerStaff(prisma, staffPseudonymizedId),
  );
}
