// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import { getIsolationScope } from "@sentry/node";
import { TRPCError } from "@trpc/server";
import _ from "lodash";

import {
  CaseStatus,
  Prisma,
  PrismaClient,
  SAREventStaffRole,
  SAREventType,
} from "~@sentencing/prisma/client";
import { handlePrismaError } from "~@sentencing/trpc/errors";
import { baseProcedure, router } from "~@sentencing/trpc/init";
import { SAR_LOCKED_ERROR_MESSAGE } from "~@sentencing/trpc/routes/sar/constants";
import {
  lookUpSARInsight,
  SAR_INSIGHT_SELECT,
  sarEventActor,
  saveInsightSnapshot,
  snapshotToInsight,
} from "~@sentencing/trpc/routes/sar/sar.helpers";
import {
  createDrugHistorySchema,
  createEmploymentHistorySchema,
  createPriorTreatmentHistorySchema,
  deleteDrugHistorySchema,
  deleteEmploymentHistorySchema,
  deletePriorTreatmentHistorySchema,
  getSARByIDInputSchema,
  getSARInsightSchema,
  getSARsByClientInputSchema,
  getSARsForStaffInputSchema,
  ORAS_FIELDS,
  recordSAROpenedSchema,
  signSARSchema,
  updateDrugHistorySchema,
  updateEmploymentHistorySchema,
  updatePriorTreatmentHistorySchema,
  updateSARSchema,
} from "~@sentencing/trpc/routes/sar/sar.schema";
import {
  buildSARStaffFilter,
  canAccessSARAssignee,
  fetchCallerStaff,
  fetchStaffById,
  resolveAssignedTo,
  sarAccessFilter,
  sarStaffAccessFilter,
  StaffInfo,
  supervisedDistrictId,
} from "~@sentencing/trpc/routes/staff/staff.helpers";

// Locked SARs are read-only for everyone, internal users included. Edits
// check this up front (assertSAREditable/assertEditable) for a clear error,
// and also put it in the write's own `where`, so a SAR locked between the
// check and the write still isn't changed.
const UNLOCKED_SAR_WHERE = {
  lockedAt: null,
} satisfies Prisma.SentencingAssessmentReportWhereInput;

// The SARs unlockSAR can unlock.
const LOCKED_SAR_WHERE = {
  lockedAt: { not: null },
} satisfies Prisma.SentencingAssessmentReportWhereInput;

// What assertEditable needs from a history record: its SAR's lock state.
const SAR_LOCK_STATE_SELECT = {
  sentencingAssessmentReport: { select: { lockedAt: true } },
} as const;

// Any manual create/update/delete of an employment history record means fresh
// MOCIS imports should no longer overwrite this SAR's employment history —
// see hasManuallyUpdatedEmploymentHistory on SentencingAssessmentReport.
function markEmploymentHistoryManuallyUpdated(
  prisma: Prisma.TransactionClient,
  sarId: string,
) {
  return prisma.sentencingAssessmentReport.update({
    where: { id: sarId, ...UNLOCKED_SAR_WHERE },
    data: { hasManuallyUpdatedEmploymentHistory: true },
  });
}

// A finished SAR is Complete and locked: status is Complete and lockedAt is
// set. Any PO can view and download a Complete and locked SAR, not just its
// assignee or their supervisor. Neither the Complete status nor the lock is
// enough on its own, and a SAR the assignee unlocks to edit loses that access
// until it locks again.
const FINISHED_SAR_WHERE = {
  ...LOCKED_SAR_WHERE,
  status: CaseStatus.Complete,
} satisfies Prisma.SentencingAssessmentReportWhereInput;

// The FINISHED_SAR_WHERE rule for a SAR that's already loaded.
function isFinishedSAR(sar: {
  lockedAt: Date | null;
  status: CaseStatus;
}): boolean {
  return sar.lockedAt !== null && sar.status === CaseStatus.Complete;
}

// Matches the SAR with this id if staff can read it: it's accessible to them
// (sarStaffAccessFilter), or it's Complete and locked (FINISHED_SAR_WHERE), so
// a Tasks supervision officer can download a client's SAR from their profile
// page. Editing endpoints don't get that carve-out. No staff means an internal
// user, who is unrestricted -- handled as a separate branch rather than
// spreading sarStaffAccessFilter's {} into the OR array, since an empty object
// there isn't a no-op match.
function readableSARWhere(
  id: string,
  staff: StaffInfo | undefined,
): Prisma.SentencingAssessmentReportWhereInput {
  if (!staff) return { id };

  return {
    id,
    OR: [FINISHED_SAR_WHERE, sarStaffAccessFilter(staff)],
  };
}

// A SAR the caller can't read gets the same error as one that doesn't exist,
// so the response doesn't reveal which SAR ids are real.
function sarNotFoundError() {
  return new TRPCError({
    code: "NOT_FOUND",
    message: "Sentencing Assessment Report with that id was not found",
  });
}

function sarLockForbiddenError() {
  return new TRPCError({
    code: "FORBIDDEN",
    message:
      "You do not have access to lock or unlock this Sentencing Assessment Report",
  });
}

type SARLockContext = {
  prisma: PrismaClient;
  staffPseudonymizedId: string | undefined;
  isRecidivizUser: boolean;
  hasSARRouteAccess: boolean;
};

// Matches the SAR with this id if the caller can lock or unlock it, and
// returns the caller's Staff row, which is undefined for a Recidiviz user.
// Staff need SAR access and must be its assignee or their supervisor. A
// caller without a staff id must be a Recidiviz user. Anyone else gets
// FORBIDDEN, including a PO who can read the SAR only because it's Complete
// and locked.
async function lockableSARWhere(
  {
    prisma,
    staffPseudonymizedId,
    isRecidivizUser,
    hasSARRouteAccess,
  }: SARLockContext,
  id: string,
): Promise<{
  where: Prisma.SentencingAssessmentReportWhereInput;
  staff: StaffInfo | undefined;
}> {
  if (!staffPseudonymizedId) {
    if (!isRecidivizUser) throw sarLockForbiddenError();
    return { where: { id }, staff: undefined };
  }
  if (!hasSARRouteAccess) throw sarLockForbiddenError();
  const staff = await fetchCallerStaff(prisma, staffPseudonymizedId);
  return { where: { id, ...sarStaffAccessFilter(staff) }, staff };
}

// Changes the SAR from fromState to lockState and returns its lock state. If
// nothing changed, the SAR was already in lockState or the caller can't lock
// it, so this reads it back to tell which, and throws FORBIDDEN in the second
// case. Given an event, it logs it by the caller in the same transaction when
// the SAR changed, and also when it was already in lockState if
// logWhenUnchanged is set.
async function setSARLockState(
  ctx: SARLockContext,
  id: string,
  fromState: Prisma.SentencingAssessmentReportWhereInput,
  lockState: { lockedAt: Date | null; isManuallyUnlocked: boolean },
  event?: { type: SAREventType; logWhenUnchanged: boolean },
) {
  const { where, staff } = await lockableSARWhere(ctx, id);
  return ctx.prisma.$transaction(async (tx) => {
    const { count } = await tx.sentencingAssessmentReport.updateMany({
      where: { ...where, ...fromState },
      data: lockState,
    });

    let state = lockState;
    if (count === 0) {
      const sar = await tx.sentencingAssessmentReport.findFirst({
        where,
        select: { lockedAt: true, isManuallyUnlocked: true },
      });
      if (!sar) throw sarLockForbiddenError();
      state = sar;
    }

    if (event && (count > 0 || event.logWhenUnchanged)) {
      await tx.sAREvent.create({
        data: {
          type: event.type,
          ...sarEventActor(ctx.isRecidivizUser, staff, null),
          sentencingAssessmentReportId: id,
        },
        select: { id: true },
      });
    }
    return state;
  });
}

// Logs an event of this type by the caller on the SAR with this id. Anyone who
// can read the SAR can log one, so locked and archived reports log events too.
// The event has no staffRole. A caller who can't be attributed gets FORBIDDEN,
// and a SAR they can't read gets NOT_FOUND.
async function recordSARReaderEvent(
  {
    prisma,
    staffPseudonymizedId,
    isRecidivizUser,
  }: Pick<
    SARLockContext,
    "prisma" | "staffPseudonymizedId" | "isRecidivizUser"
  >,
  id: string,
  type: SAREventType,
) {
  const staff = await fetchCallerStaff(prisma, staffPseudonymizedId);
  // Before the lookup, so a caller who can't be attributed gets FORBIDDEN
  // whether or not the id is real.
  const actor = sarEventActor(isRecidivizUser, staff, null);
  const sar = await prisma.sentencingAssessmentReport.findFirst({
    where: readableSARWhere(id, staff),
    select: { id: true },
  });
  if (!sar) throw sarNotFoundError();

  await prisma.sAREvent.create({
    data: { type, ...actor, sentencingAssessmentReportId: sar.id },
    select: { id: true },
  });
}

// Distinct from the FORBIDDEN no-access error so the frontend can tell the
// user the report is locked rather than that they lack access. The frontend
// reloads the SAR on any CONFLICT, so no other sentencing error should use
// that code.
function sarLockedError() {
  return new TRPCError({
    code: "CONFLICT",
    message: SAR_LOCKED_ERROR_MESSAGE,
  });
}

// An editable SAR's assignee and their district, and the caller's Staff row,
// which is undefined for an internal user.
type EditableSAR = {
  staffId: string | null;
  assigneeDistrictId: string | null;
  staff: StaffInfo | undefined;
};

// Tags the current Sentry event with whether the record a FORBIDDEN edit
// targeted exists at all, so triage can tell a caller without access from a
// stale or deleted id. recordExists looks the id up without access scoping,
// so its result goes only to Sentry, never into the response.
async function tagRecordExists(recordExists: () => Promise<boolean>) {
  getIsolationScope().setTag("record_exists", await recordExists());
}

// Throws FORBIDDEN unless the given SAR is accessible to staffPseudonymizedId
// (its assignee or their district/org-wide supervisor), and
// CONFLICT if it's locked. No staffPseudonymizedId means an
// internal user, who skips the staff scoping but not the lock. Shared by every
// mutation that operates directly on a SAR id.
async function assertSAREditable(
  prisma: PrismaClient,
  sarId: string,
  staffPseudonymizedId: string | undefined,
): Promise<EditableSAR> {
  const staff = await fetchCallerStaff(prisma, staffPseudonymizedId);
  const sar = await prisma.sentencingAssessmentReport.findFirst({
    where: {
      id: sarId,
      ...sarStaffAccessFilter(staff),
    },
    select: {
      staffId: true,
      lockedAt: true,
      staff: { select: { districtId: true } },
    },
  });
  if (!sar) {
    await tagRecordExists(
      async () =>
        (await prisma.sentencingAssessmentReport.count({
          where: { id: sarId },
        })) > 0,
    );
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        "You do not have access to edit this Sentencing Assessment Report",
    });
  }
  if (sar.lockedAt) throw sarLockedError();
  return {
    staffId: sar.staffId,
    assigneeDistrictId: sar.staff?.districtId ?? null,
    staff,
  };
}

// Throws FORBIDDEN unless the caller may add the role's signature to a SAR.
// Only the assignee signs as the officer, and only a district supervisor in
// the assignee's district signs as the supervisor. Recidiviz users have no
// Staff row and may sign either role.
function assertCanSignSAR(
  role: SAREventStaffRole,
  { staffId: assigneeId, assigneeDistrictId, staff }: EditableSAR,
  isRecidivizUser: boolean,
) {
  const forbidden = (message: string) =>
    new TRPCError({ code: "FORBIDDEN", message });

  if (!staff) {
    // assertSAREditable skips staff scoping for any caller without a staff
    // id, but only Recidiviz users may sign without one.
    if (!isRecidivizUser) {
      throw forbidden("You do not have permission to sign this report.");
    }
    return;
  }

  const isDirectReport = staff.externalId === assigneeId;
  const isAssigneesDistrictSupervisor =
    !isDirectReport &&
    assigneeDistrictId !== null &&
    supervisedDistrictId(staff) === assigneeDistrictId;

  if (role === SAREventStaffRole.Officer && !isDirectReport) {
    throw forbidden(
      "You do not have permission to sign for the officer assigned to this case.",
    );
  }
  if (role === SAREventStaffRole.Supervisor && !isAssigneesDistrictSupervisor) {
    throw forbidden(
      "You do not have permission to sign for the supervisor assigned to this case.",
    );
  }
}

// Throws FORBIDDEN unless `findRecord` resolves to a record, and
// CONFLICT if that record's SAR is locked. Shared by the history
// CRUD mutations, which each look up their child record (employment/drug/
// prior-treatment history) scoped to an accessible SAR via its own delegate
// -- `findRecord` supplies that delegate-specific lookup, this just owns the
// shared access and lock handling. The lookup runs for internal users too, so
// they can't edit a locked SAR's history either. When findRecord finds
// nothing, recordExists (if given) runs only to tag the Sentry event; see
// tagRecordExists.
async function assertEditable(
  findRecord: () => Promise<{
    sentencingAssessmentReport: { lockedAt: Date | null };
  } | null>,
  label: string,
  recordExists?: () => Promise<boolean>,
): Promise<void> {
  const record = await findRecord();
  if (!record) {
    if (recordExists) await tagRecordExists(recordExists);
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `You do not have access to edit this ${label}`,
    });
  }
  if (record.sentencingAssessmentReport.lockedAt) throw sarLockedError();
}

export const sarRouter = router({
  getSARInsight: baseProcedure
    .input(getSARInsightSchema)
    .query(
      async ({ input: { sarId }, ctx: { prisma, staffPseudonymizedId } }) => {
        const sar = await prisma.sentencingAssessmentReport.findFirst({
          where: readableSARWhere(
            sarId,
            await fetchCallerStaff(prisma, staffPseudonymizedId),
          ),
          select: SAR_INSIGHT_SELECT,
        });

        if (!sar) throw sarNotFoundError();

        // dataAsOf is set only for a locked report without a snapshot, whose
        // insight is live and can change after each import, so the report
        // notes which date its numbers reflect. It's set even when there's
        // no insight, so the report can show there was none as of that date.
        // Reports with a snapshot don't show the note, so they return null.
        if (sar.lockedAt !== null && sar.insightSnapshot) {
          return {
            insight: snapshotToInsight(sar.insightSnapshot),
            dataAsOf: null,
          };
        }

        const insight = await lookUpSARInsight(sar, prisma);

        // Until the report is locked, every load replaces its snapshot with
        // the current insight, so the snapshot holds the last insight shown.
        // TODO(MO-34): Save the snapshot only when the report is downloaded
        // and locked, instead of on every load.
        if (sar.lockedAt === null) {
          await saveInsightSnapshot(prisma, sar.id, insight);
          return { insight, dataAsOf: null };
        }

        // A locked report without a snapshot was locked before snapshots
        // existed, so it shows the current insight, which may differ from
        // what the officer saw when they submitted it. It always reads the
        // current Insight table, so its data is as of today; this is the
        // permanent behavior for those reports, not a temporary fallback.
        return { insight, dataAsOf: new Date() };
      },
    ),

  getSAR: baseProcedure
    .input(getSARByIDInputSchema)
    .query(async ({ input: { id }, ctx: { prisma, staffPseudonymizedId } }) => {
      // Fold the access check into the main query: one round trip instead of two.
      const sarData = await prisma.sentencingAssessmentReport.findFirst({
        where: readableSARWhere(
          id,
          await fetchCallerStaff(prisma, staffPseudonymizedId),
        ),
        omit: {
          staffId: true,
          clientId: true,
          createdAt: true,
        },
        include: {
          staff: {
            select: {
              externalId: true,
              pseudonymizedId: true,
              fullName: true,
              email: true,
              officeAddress: true,
              officePhoneNumber: true,
              districtId: true,
              district: {
                select: {
                  name: true,
                },
              },
            },
          },
          charges: {
            omit: {
              createdAt: true,
              updatedAt: true,
              sentencingAssessmentReportId: true,
            },
          },
          drugHistories: {
            omit: {
              createdAt: true,
              updatedAt: true,
              sentencingAssessmentReportId: true,
            },
          },
          employmentHistories: {
            omit: {
              updatedAt: true,
              sentencingAssessmentReportId: true,
            },
          },
          priorTreatmentHistories: {
            omit: {
              createdAt: true,
              updatedAt: true,
              sentencingAssessmentReportId: true,
            },
          },
          client: {
            select: {
              fullName: true,
              gender: true, // Returned for display but not editable (state data)
              raceOrEthnicity: true, // Returned for display but not editable (state data)
              externalId: true,
              birthDate: true, // Returned for display but not editable (state data)
              motherName: true,
              fatherName: true,
              guardianName: true,
              DOCTreatmentHistories: {
                select: {
                  id: true,
                  programCategory: true,
                  programName: true,
                  completedOn: true,
                  createdAt: true,
                },
              },
            },
          },
        },
      });

      if (!sarData) throw sarNotFoundError();

      return sarData;
    }),

  getSARsForStaff: baseProcedure
    .input(getSARsForStaffInputSchema)
    .query(
      async ({
        input: { staffPseudonymizedId: requestedPseudonymizedId },
        ctx: { prisma, staffPseudonymizedId },
      }) => {
        // Regular users: JWT-derived staffPseudonymizedId is always used for scoping.
        // Recidiviz internal users: no JWT pseudo ID, so fall back to requestedPseudonymizedId
        // to support impersonation. One of the two must resolve -- there is no
        // legitimate unrestricted case.
        const lookupId = staffPseudonymizedId ?? requestedPseudonymizedId;
        if (!lookupId) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message:
              "A staffPseudonymizedId is required to look up SARs for staff",
          });
        }

        const staff = await fetchStaffById(prisma, lookupId);
        const staffFilter = buildSARStaffFilter(staff);

        const sars = await prisma.sentencingAssessmentReport.findMany({
          where: { staff: staffFilter },
          select: {
            id: true,
            status: true,
            dueDate: true,
            courtDate: true,
            completionDate: true,
            isManuallyUnlocked: true,
            reportType: true,
            isVictimImpactOnly: true,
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
          },
        });

        return sars.map(({ staff: sarStaff, ...rest }) => ({
          ...rest,
          assignedTo: resolveAssignedTo(
            sarStaff?.pseudonymizedId,
            staffPseudonymizedId,
            sarStaff?.fullName,
          ),
        }));
      },
    ),

  // Returns the SARs for a given client. Called from a client's profile page in
  // Tasks/Workflows, where the caller supervises the client but isn't necessarily
  // the PSI officer assigned to their SAR -- so every row is returned regardless
  // of caller. `currentUserHasAccess` (Complete and locked, or normal SAR access via
  // `canAccessSARAssignee` plus `hasSARRouteAccess`) tells the Tasks FE whether
  // to render a link; if not, the row still shows as plain status text.
  // isFinished tells it whether that link downloads the report, and lockedAt
  // and isManuallyUnlocked pick the row's label. State
  // isolation is already handled upstream by the per-state Prisma client, so
  // no extra scoping is needed here.
  getSARsByClient: baseProcedure
    .input(getSARsByClientInputSchema)
    .query(
      async ({
        input: { clientExternalId },
        ctx: { prisma, staffPseudonymizedId, hasSARRouteAccess },
      }) => {
        // Independent of each other (requestingStaff is only consumed below
        // in the per-row currentUserHasAccess computation, not in the query's
        // `where`) so run them concurrently instead of round-tripping twice.
        const [requestingStaff, sars] = await Promise.all([
          fetchCallerStaff(prisma, staffPseudonymizedId),
          prisma.sentencingAssessmentReport.findMany({
            where: {
              clientId: clientExternalId,
            },
            select: {
              id: true,
              externalId: true,
              status: true,
              lockedAt: true,
              isManuallyUnlocked: true,
              reportType: true,
              staff: {
                select: {
                  pseudonymizedId: true,
                  districtId: true,
                },
              },
            },
          }),
        ]);

        return sars.map(({ staff, ...rest }) => {
          // Deliberately not the "no requestingStaff means an internal user,
          // who is unrestricted" convention used elsewhere in this file: this
          // field decides whether the Tasks FE renders a working link, and an
          // internal user has no real assignee/supervisor relationship to
          // anything, so exempting them here would defeat the whole point of
          // gating the link to the assignee or their supervisor.
          // hasSARRouteAccess also gates this branch: an assignee/supervisor
          // on paper may not be onboarded to the tool yet (SAR rolls out
          // gradually). Doesn't apply to a Complete and locked SAR -- any PPO
          // can view it regardless of their own SAR access.
          const isFinished = isFinishedSAR(rest);
          const currentUserHasAccess =
            isFinished ||
            (!!requestingStaff &&
              hasSARRouteAccess &&
              canAccessSARAssignee(requestingStaff, staff));

          return {
            ...rest,
            staff: staff ? { pseudonymizedId: staff.pseudonymizedId } : null,
            currentUserHasAccess,
            isFinished,
          };
        });
      },
    ),

  updateSAR: baseProcedure
    .input(updateSARSchema)
    .mutation(
      async ({
        input: { id, attributes },
        ctx: { prisma, staffPseudonymizedId },
      }) => {
        await assertSAREditable(prisma, id, staffPseudonymizedId);
        try {
          const { motherName, fatherName, guardianName, charges } = attributes;

          const updateData: Prisma.SentencingAssessmentReportUpdateInput = {
            ..._.omit(attributes, [
              "motherName",
              "fatherName",
              "guardianName",
              "charges",
            ]),
          };

          if (ORAS_FIELDS.some((f) => attributes[f] !== undefined)) {
            updateData.ORASEnteredManually = true;
            updateData.ORASLastUpdatedAt = new Date();
          }

          // Cast metadata to Prisma's InputJsonValue if provided.
          // Explanation: Prisma stores JSON data and expects type `InputJsonValue` (any valid JSON).
          // Our `SARMetadata` type is a specific structured object (sections, statuses, etc.).
          // Even though our structure IS valid JSON, TypeScript doesn't automatically know
          // that `SARMetadata` is compatible with `InputJsonValue`.
          // The cast tells TypeScript: "This specific structure is valid JSON that Prisma can store."
          // The Zod schema (`SARMetadataSchema`) still validates the structure at runtime.
          if (attributes.metadata !== undefined) {
            updateData.metadata = attributes.metadata as Prisma.InputJsonValue;
          }

          // Update client fields if provided
          const clientUpdateFields: Prisma.ClientUpdateInput = {};
          if (motherName !== undefined)
            clientUpdateFields.motherName = motherName;
          if (fatherName !== undefined)
            clientUpdateFields.fatherName = fatherName;
          if (guardianName !== undefined)
            clientUpdateFields.guardianName = guardianName;

          if (Object.keys(clientUpdateFields).length > 0) {
            updateData.client = {
              update: clientUpdateFields,
            };
          }
          // Handle charges - upsert by ID to preserve imported charges
          if (charges !== undefined && charges !== null) {
            updateData.charges = {
              update: charges.map((charge) => ({
                where: { id: charge.id },
                data: {
                  prosecutingAttorney: charge.prosecutingAttorney,
                  defenseAttorney: charge.defenseAttorney,
                  pleaAgreement: charge.pleaAgreement,
                  pleaDate: charge.pleaDate,
                  sentencingDate: charge.sentencingDate,
                },
              })),
            };
          }

          await prisma.sentencingAssessmentReport.update({
            where: { id, ...UNLOCKED_SAR_WHERE },
            data: updateData,
          });
        } catch (e) {
          handlePrismaError(
            e,
            "Sentencing Assessment Report with that id was not found",
          );
        }
      },
    ),

  // Adds the caller's signature as the SAR's officer or supervisor, and logs
  // a Signed event with it. See assertCanSignSAR for who may sign.
  signSAR: baseProcedure
    .input(signSARSchema)
    .mutation(
      async ({
        input: { id, role, signature, title },
        ctx: { prisma, staffPseudonymizedId, isRecidivizUser },
      }) => {
        const editableSAR = await assertSAREditable(
          prisma,
          id,
          staffPseudonymizedId,
        );
        assertCanSignSAR(role, editableSAR, isRecidivizUser);

        const signedAt = new Date();
        const signatureData =
          role === SAREventStaffRole.Officer
            ? {
                officerSignature: signature,
                officerTitle: title,
                officerLastSignedAt: signedAt,
              }
            : {
                supervisorSignature: signature,
                supervisorTitle: title,
                supervisorLastSignedAt: signedAt,
              };
        const actor = sarEventActor(isRecidivizUser, editableSAR.staff, role);

        try {
          // A nested write runs as one transaction, so the signature and its
          // event save together or not at all.
          await prisma.sentencingAssessmentReport.update({
            where: { id, ...UNLOCKED_SAR_WHERE },
            data: {
              ...signatureData,
              events: { create: { type: SAREventType.Signed, ...actor } },
            },
            select: { id: true },
          });
        } catch (e) {
          handlePrismaError(
            e,
            "Sentencing Assessment Report with that id was not found",
          );
        }

        return { signedAt };
      },
    ),

  // Locks the SAR when its PDF is downloaded, logs a Downloaded event, and
  // returns its lock state. A SAR that's already locked keeps its original
  // lockedAt, but still logs the download, since every call follows one.
  // Locking clears isManuallyUnlocked, since the user is done with the edits
  // they unlocked the report for. See lockableSARWhere for who can lock it.
  lockSAR: baseProcedure
    .input(getSARByIDInputSchema)
    .mutation(({ input: { id }, ctx }) =>
      setSARLockState(
        ctx,
        id,
        UNLOCKED_SAR_WHERE,
        { lockedAt: new Date(), isManuallyUnlocked: false },
        { type: SAREventType.Downloaded, logWhenUnchanged: true },
      ),
    ),

  // Unlocks the SAR so the user can update and edit it, logs an Unlocked
  // event, and returns its lock state. isManuallyUnlocked tells the app to
  // show the message for a report the user unlocked, and keeps the import
  // from locking it again from MO's completion date. See lockableSARWhere for
  // who can unlock it.
  unlockSAR: baseProcedure
    .input(getSARByIDInputSchema)
    .mutation(({ input: { id }, ctx }) =>
      setSARLockState(
        ctx,
        id,
        LOCKED_SAR_WHERE,
        { lockedAt: null, isManuallyUnlocked: true },
        { type: SAREventType.Unlocked, logWhenUnchanged: false },
      ),
    ),

  // Logs an Opened event when someone opens the SAR's report page. Anyone who
  // can read the SAR can open it, so locked reports, including ones an
  // unrelated PO opens once they're Complete and locked, log opens too. The
  // event has no staffRole.
  recordSAROpened: baseProcedure
    .input(recordSAROpenedSchema)
    .mutation(({ input: { id }, ctx }) =>
      recordSARReaderEvent(ctx, id, SAREventType.Opened),
    ),

  // Logs a Downloaded event for a download that doesn't lock the SAR, such as
  // one of a report that's already locked, or one from Tasks. lockSAR logs the
  // download that locks it. See recordSARReaderEvent for who can log one.
  recordSARDownloaded: baseProcedure
    .input(getSARByIDInputSchema)
    .mutation(({ input: { id }, ctx }) =>
      recordSARReaderEvent(ctx, id, SAREventType.Downloaded),
    ),

  // Employment History CRUD mutations
  createEmploymentHistory: baseProcedure
    .input(createEmploymentHistorySchema)
    .mutation(async ({ input, ctx: { prisma, staffPseudonymizedId } }) => {
      await assertSAREditable(prisma, input.sarId, staffPseudonymizedId);

      try {
        const { sarId, ...data } = input;
        const [created] = await prisma.$transaction([
          prisma.employmentHistory.create({
            data: {
              ...data,
              sentencingAssessmentReport: {
                connect: { id: sarId, ...UNLOCKED_SAR_WHERE },
              },
            },
          }),
          markEmploymentHistoryManuallyUpdated(prisma, sarId),
        ]);
        return created;
      } catch (e) {
        handlePrismaError(
          e,
          "Sentencing Assessment Report with that id was not found",
        );
      }
    }),

  updateEmploymentHistory: baseProcedure
    .input(updateEmploymentHistorySchema)
    .mutation(async ({ input, ctx: { prisma, staffPseudonymizedId } }) => {
      await assertEditable(
        async () =>
          prisma.employmentHistory.findFirst({
            where: {
              id: input.id,
              sentencingAssessmentReport: await sarAccessFilter(
                prisma,
                staffPseudonymizedId,
              ),
            },
            select: SAR_LOCK_STATE_SELECT,
          }),
        "employment history record",
        async () =>
          (await prisma.employmentHistory.count({ where: { id: input.id } })) >
          0,
      );

      try {
        const { id, ...data } = input;
        return await prisma.employmentHistory.update({
          where: { id, sentencingAssessmentReport: UNLOCKED_SAR_WHERE },
          data: {
            ...data,
            sentencingAssessmentReport: {
              update: { hasManuallyUpdatedEmploymentHistory: true },
            },
          },
        });
      } catch (e) {
        handlePrismaError(
          e,
          "Employment history record with that id was not found",
        );
      }
    }),

  deleteEmploymentHistory: baseProcedure
    .input(deleteEmploymentHistorySchema)
    .mutation(async ({ input, ctx: { prisma, staffPseudonymizedId } }) => {
      await assertEditable(
        async () =>
          prisma.employmentHistory.findFirst({
            where: {
              id: input.id,
              sentencingAssessmentReport: await sarAccessFilter(
                prisma,
                staffPseudonymizedId,
              ),
            },
            select: SAR_LOCK_STATE_SELECT,
          }),
        "employment history record",
        async () =>
          (await prisma.employmentHistory.count({ where: { id: input.id } })) >
          0,
      );

      try {
        // Interactive transaction so we can flag the parent SAR using the
        // sarId off the deleted row, without a separate lookup query first.
        return await prisma.$transaction(async (tx) => {
          const deleted = await tx.employmentHistory.delete({
            where: {
              id: input.id,
              sentencingAssessmentReport: UNLOCKED_SAR_WHERE,
            },
          });
          await markEmploymentHistoryManuallyUpdated(
            tx,
            deleted.sentencingAssessmentReportId,
          );
          return deleted;
        });
      } catch (e) {
        handlePrismaError(
          e,
          "Employment history record with that id was not found",
        );
      }
    }),

  // Substance Use History CRUD mutations
  createDrugHistory: baseProcedure
    .input(createDrugHistorySchema)
    .mutation(async ({ input, ctx: { prisma, staffPseudonymizedId } }) => {
      await assertSAREditable(prisma, input.sarId, staffPseudonymizedId);

      try {
        const { sarId, ...data } = input;
        return await prisma.drugHistory.create({
          data: {
            ...data,
            sentencingAssessmentReport: {
              connect: { id: sarId, ...UNLOCKED_SAR_WHERE },
            },
          },
        });
      } catch (e) {
        handlePrismaError(
          e,
          "Sentencing Assessment Report with that id was not found",
        );
      }
    }),

  updateDrugHistory: baseProcedure
    .input(updateDrugHistorySchema)
    .mutation(async ({ input, ctx: { prisma, staffPseudonymizedId } }) => {
      await assertEditable(
        async () =>
          prisma.drugHistory.findFirst({
            where: {
              id: input.id,
              sentencingAssessmentReport: await sarAccessFilter(
                prisma,
                staffPseudonymizedId,
              ),
            },
            select: SAR_LOCK_STATE_SELECT,
          }),
        "substance use history record",
        async () =>
          (await prisma.drugHistory.count({ where: { id: input.id } })) > 0,
      );

      try {
        const { id, ...data } = input;
        return await prisma.drugHistory.update({
          where: { id, sentencingAssessmentReport: UNLOCKED_SAR_WHERE },
          data,
        });
      } catch (e) {
        handlePrismaError(
          e,
          "Substance use history record with that id was not found",
        );
      }
    }),

  deleteDrugHistory: baseProcedure
    .input(deleteDrugHistorySchema)
    .mutation(async ({ input, ctx: { prisma, staffPseudonymizedId } }) => {
      await assertEditable(
        async () =>
          prisma.drugHistory.findFirst({
            where: {
              id: input.id,
              sentencingAssessmentReport: await sarAccessFilter(
                prisma,
                staffPseudonymizedId,
              ),
            },
            select: SAR_LOCK_STATE_SELECT,
          }),
        "substance use history record",
        async () =>
          (await prisma.drugHistory.count({ where: { id: input.id } })) > 0,
      );

      try {
        return await prisma.drugHistory.delete({
          where: {
            id: input.id,
            sentencingAssessmentReport: UNLOCKED_SAR_WHERE,
          },
        });
      } catch (e) {
        handlePrismaError(
          e,
          "Substance use history record with that id was not found",
        );
      }
    }),

  // Prior Treatment History CRUD mutations
  createPriorTreatmentHistory: baseProcedure
    .input(createPriorTreatmentHistorySchema)
    .mutation(async ({ input, ctx: { prisma, staffPseudonymizedId } }) => {
      await assertSAREditable(prisma, input.sarId, staffPseudonymizedId);

      try {
        const { sarId, ...data } = input;
        return await prisma.priorTreatmentHistory.create({
          data: {
            ...data,
            sentencingAssessmentReport: {
              connect: { id: sarId, ...UNLOCKED_SAR_WHERE },
            },
          },
        });
      } catch (e) {
        handlePrismaError(
          e,
          "Sentencing Assessment Report with that id was not found",
        );
      }
    }),

  updatePriorTreatmentHistory: baseProcedure
    .input(updatePriorTreatmentHistorySchema)
    .mutation(async ({ input, ctx: { prisma, staffPseudonymizedId } }) => {
      await assertEditable(
        async () =>
          prisma.priorTreatmentHistory.findFirst({
            where: {
              id: input.id,
              sentencingAssessmentReport: await sarAccessFilter(
                prisma,
                staffPseudonymizedId,
              ),
            },
            select: SAR_LOCK_STATE_SELECT,
          }),
        "prior treatment history record",
        async () =>
          (await prisma.priorTreatmentHistory.count({
            where: { id: input.id },
          })) > 0,
      );

      try {
        const { id, ...data } = input;
        return await prisma.priorTreatmentHistory.update({
          where: { id, sentencingAssessmentReport: UNLOCKED_SAR_WHERE },
          data,
        });
      } catch (e) {
        handlePrismaError(
          e,
          "Prior treatment history record with that id was not found",
        );
      }
    }),

  deletePriorTreatmentHistory: baseProcedure
    .input(deletePriorTreatmentHistorySchema)
    .mutation(async ({ input, ctx: { prisma, staffPseudonymizedId } }) => {
      await assertEditable(
        async () =>
          prisma.priorTreatmentHistory.findFirst({
            where: {
              id: input.id,
              sentencingAssessmentReport: await sarAccessFilter(
                prisma,
                staffPseudonymizedId,
              ),
            },
            select: SAR_LOCK_STATE_SELECT,
          }),
        "prior treatment history record",
        async () =>
          (await prisma.priorTreatmentHistory.count({
            where: { id: input.id },
          })) > 0,
      );

      try {
        return await prisma.priorTreatmentHistory.delete({
          where: {
            id: input.id,
            sentencingAssessmentReport: UNLOCKED_SAR_WHERE,
          },
        });
      } catch (e) {
        handlePrismaError(
          e,
          "Prior treatment history record with that id was not found",
        );
      }
    }),
});
