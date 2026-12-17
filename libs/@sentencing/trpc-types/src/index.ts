// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2026 Recidiviz, Inc.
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

// intended use of TRPC to share from server to client
// eslint-disable-next-line @nx/enforce-module-boundaries
export type { AppRouter } from "~@sentencing/trpc";

const CLASSIFICATION_TYPE_ORDER: Record<string, number> = {
  FELONY: 0,
  MISDEMEANOR: 1,
  INFRACTION: 2,
};

// Severity ordering for charge classification subtype: A > B > C > D > E > U > null
const CLASSIFICATION_SUBTYPE_ORDER: Record<string, number> = {
  A: 0,
  B: 1,
  C: 2,
  D: 3,
  E: 4,
  U: 5,
};

export type MostSevereCharge = {
  offenseName: string;
  // e.g. "Felony A", "Misdemeanor", null if unclassified
  offenseClass: string | null;
};

// SAR: archived once completionDate is set (investigation closed in OPII),
// unless the officer reopened it to edit (isSARReopened). A reopened report is
// back on their active list until they download it again, which locks it and
// clears isManuallyUnlocked. completionDate is only ever backfilled from an
// already-closed investigation, never scheduled ahead, so there's no
// future-dated case to guard against.
// e.g. { completionDate: new Date("2024-01-01"), isManuallyUnlocked: false } → true
// e.g. { completionDate: new Date("2024-01-01"), isManuallyUnlocked: true } → false
// e.g. { completionDate: null, isManuallyUnlocked: false } → false
export function isSARArchived(sar: {
  completionDate?: Date | null;
  isManuallyUnlocked?: boolean;
}): boolean {
  return !!sar.completionDate && !sar.isManuallyUnlocked;
}

// SAR: reopened when the officer unlocked it to edit, which keeps it on their
// active list until they download it again. Only SARs have
// isManuallyUnlocked, so a PSI case is never reopened.
// e.g. { isManuallyUnlocked: true } → true
// e.g. { isManuallyUnlocked: false } → false
export function isSARReopened(sar: { isManuallyUnlocked?: boolean }): boolean {
  return !!sar.isManuallyUnlocked;
}

// Returns the severity rank of a charge as a tuple for comparison.
// Lower values are more severe. Returns [Infinity, Infinity] for unclassified charges.
export function getChargeSeverityRank(charge: {
  classificationType: string | null | undefined;
  classificationSubtype: string | null | undefined;
}): [number, number] {
  const type =
    charge.classificationType != null
      ? CLASSIFICATION_TYPE_ORDER[charge.classificationType] ?? Infinity
      : Infinity;
  const subtype =
    charge.classificationSubtype != null
      ? CLASSIFICATION_SUBTYPE_ORDER[charge.classificationSubtype] ?? Infinity
      : Infinity;
  return [type, subtype];
}

// Compares two severity ranks: returns negative if a is more severe, positive if b is more severe, 0 if equal.
export function compareSeverityRanks(
  a: [number, number],
  b: [number, number],
): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] - b[1];
  return 0;
}

// Returns a copy of charges sorted most severe first.
export function sortChargesBySeverity<
  T extends Parameters<typeof getChargeSeverityRank>[0],
>(charges: readonly T[]): T[] {
  return [...charges].sort((a, b) =>
    compareSeverityRanks(getChargeSeverityRank(a), getChargeSeverityRank(b)),
  );
}

// e.g. ("FELONY", "A") → "Felony A", ("MISDEMEANOR", null) → "Misdemeanor"
function formatOffenseClass(
  type: string | null | undefined,
  subtype: string | null | undefined,
): string | null {
  if (!type) return null;
  const formattedType = type.charAt(0) + type.slice(1).toLowerCase();
  return subtype ? `${formattedType} ${subtype}` : formattedType;
}

// A charge has no offense level when its subtype is missing or "U"
// (unclassified). An unclassified felony can be more severe than a Felony A,
// so it can't be ranked automatically against other charges.
// e.g. { classificationSubtype: "U" } → true
// e.g. { classificationSubtype: "A" } → false
function hasNoOffenseLevel(charge: {
  classificationSubtype: string | null | undefined;
}): boolean {
  return (
    charge.classificationSubtype == null || charge.classificationSubtype === "U"
  );
}

// Returns the most severe charge(s) from a list. If there is a clear winner,
// returns a single-element array. If multiple charges share the top severity
// rank (a tie), returns all of them, one per offense name, so several counts
// of the same offense don't count as a tie. Returns [] if the input is empty.
//
// Only the most severe classification type present (the "top tier") is
// considered. If any charge in the top tier has no offense level, severity
// can't be determined, so every charge in that tier is returned as a tie for
// the user to pick from. A misdemeanor without a subtype only causes a tie
// when there are no felonies, and likewise for infractions.
// e.g. [Felony C, Felony U, Misdemeanor] → [Felony C, Felony U]
// e.g. [Felony B, Misdemeanor] → [Felony B]
export function getMostSevereCharges(
  charges: {
    offense: string;
    classificationType: string | null | undefined;
    classificationSubtype: string | null | undefined;
  }[],
): MostSevereCharge[] {
  if (charges.length === 0) return [];

  const toMostSevereCharge = (c: (typeof charges)[number]) => ({
    offenseName: c.offense,
    offenseClass: formatOffenseClass(
      c.classificationType,
      c.classificationSubtype,
    ),
  });

  const ranks = charges.map(getChargeSeverityRank);
  let topRank = ranks[0];
  for (let i = 1; i < ranks.length; i++) {
    if (compareSeverityRanks(ranks[i], topRank) < 0) topRank = ranks[i];
  }

  const topTier = charges.filter((_, i) => ranks[i][0] === topRank[0]);
  const mostSevere = topTier.some(hasNoOffenseLevel)
    ? topTier
    : charges.filter((_, i) => compareSeverityRanks(ranks[i], topRank) === 0);

  // Multiple counts of the same offense are one candidate, not a tie.
  const seenOffenseNames = new Set<string>();
  return mostSevere
    .filter((c) => {
      if (seenOffenseNames.has(c.offense)) return false;
      seenOffenseNames.add(c.offense);
      return true;
    })
    .map(toMostSevereCharge);
}
