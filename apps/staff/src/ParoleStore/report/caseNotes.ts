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

import { addDays, format, subYears } from "date-fns";

import {
  CaseNoteCopy,
  caseNoteCopySchema,
  CaseNotesInput,
  ParoleCaseNote,
  ParoleReportCaseNoteTag,
} from "~datatypes";

import type { ParoleBoardReportRow } from "../../FirestoreStore";
import {
  ResolvedRow,
  ResolvedSection,
  resolveSection,
  SectionConfig,
} from "./resolveSection";

/**
 * How many years of case notes the case profile lists. The list drops older
 * notes itself rather than relying on the backend, so its caption holds
 * whatever the backend sends, as the DOR subsection does. A tagged note older
 * than this has aged out rather than been struck out.
 */
export const CASE_NOTE_YEARS = 3;

// The export keeps a note until 36 whole months have passed since it, about
// 37 months, so a note leaves the export by age only once it's older than the
// profile's three years. This margin covers the export lagging the page by a
// day or two and the time zones they count in.
const AGED_OUT_MARGIN_DAYS = 7;

/**
 * One tagged case note. The PHI sets only tag. The rest are the note itself,
 * named as on ParoleCaseNote, which the resolved section carries from Atlas,
 * or from the note's saved copy once it leaves the export. The date is
 * YYYY-MM-DD.
 */
export type CaseNoteRowFields = {
  tag: ParoleReportCaseNoteTag;
  date: string;
  type: string;
  contactTypes: string[];
  contactTypeCodes: string[];
  body: string;
};

// Case Notes has no section-level fields.
type NoFields = Record<never, never>;

export type ResolvedCaseNotes = ResolvedSection<NoFields, CaseNoteRowFields>;

export type ResolvedCaseNote = ResolvedRow<CaseNoteRowFields>;

/** A case note with the Atlas ID the report keys its tag on. */
export type IdentifiedCaseNote = ParoleCaseNote & { externalId: string };

// What the config reads each note's fields from: Atlas's note, or the note's
// saved copy once it leaves the export.
type CaseNoteAtlasRow = CaseNoteCopy & { externalId: string };

export const CASE_NOTE_TAG_LABELS: Record<ParoleReportCaseNoteTag, string> = {
  FACILITY: "Facility Notes",
  DISCIPLINARY: "Disciplinary Notes",
};

/**
 * Returns the case notes the report can tag, those with an Atlas note ID.
 *
 * @param notes - The resident's case notes as the profile sends them.
 */
export function identifiedCaseNotes(
  notes: ParoleCaseNote[] | undefined,
): IdentifiedCaseNote[] {
  return (notes ?? []).filter(
    (note): note is IdentifiedCaseNote => note.externalId !== undefined,
  );
}

/**
 * Returns the copy of a case note that its row in the report keeps.
 *
 * @param note - The note as the profile sends it.
 */
export function caseNoteCopy(note: CaseNoteCopy): CaseNoteCopy {
  const { date, type, contactTypes, contactTypeCodes, body } = note;
  return { date, type, contactTypes, contactTypeCodes, body };
}

/**
 * Names a case note by its date and type, such as "03/14/2026, Supervision
 * Notes".
 *
 * @param note - The note to name.
 */
export function caseNoteLabel(
  note: Pick<CaseNoteCopy, "date" | "type">,
): string {
  const [year, month, day] = note.date.slice(0, 10).split("-");
  return `${month}/${day}/${year}, ${note.type}`;
}

/**
 * Returns how the report's writers identify a case note's row: its Atlas
 * note ID, its label, and its copy, which each tag change refreshes.
 *
 * @param note - The note the PHI tagged.
 */
export function caseNoteReportRow(
  note: IdentifiedCaseNote,
): ParoleBoardReportRow {
  return {
    id: note.externalId,
    source: "ATLAS",
    atlasLabel: caseNoteLabel(note),
    atlasCopy: caseNoteCopy(note),
  };
}

// Newest first, as the tagged notes show, comparing YYYY-MM-DD dates as
// strings. Rows with the same date keep resolveSection's order.
function byNoteDateNewestFirst(a: ResolvedCaseNote, b: ResolvedCaseNote) {
  const aDate = a.fields.date.value ?? "";
  const bDate = b.fields.date.value ?? "";
  if (aDate === bDate) return 0;
  return aDate < bDate ? 1 : -1;
}

const caseNotesConfig: SectionConfig<
  ParoleCaseNote[] | undefined,
  CaseNoteAtlasRow,
  NoFields,
  CaseNoteRowFields
> = {
  fields: {},
  rows: {
    fromAtlas: identifiedCaseNotes,
    id: (note) => note.externalId,
    label: caseNoteLabel,
    // PHIs tag Atlas's notes and never add one.
    phiAddsRows: false,
    onlyRowsWithInput: true,
    fromCopy: (copy, id) => {
      const parsed = caseNoteCopySchema.safeParse(copy);
      return parsed.success ? { ...parsed.data, externalId: id } : undefined;
    },
    fields: {
      tag: {},
      date: { fromAtlas: (note) => note.date },
      type: { fromAtlas: (note) => note.type },
      contactTypes: { fromAtlas: (note) => note.contactTypes },
      contactTypeCodes: { fromAtlas: (note) => note.contactTypeCodes },
      body: { fromAtlas: (note) => note.body },
    },
    compare: byNoteDateNewestFirst,
  },
};

/**
 * Returns the case notes the PHI tagged, newest first. Untagged notes are left
 * out, so a submitted report's snapshot holds only the notes the PHI picked.
 * A tagged note still in the profile shows Atlas's current note. One that has
 * left the profile, because it aged out or Atlas struck it out, shows from
 * its saved copy, with status NO_LONGER_IN_ATLAS; see caseNoteLeftAtlas for
 * which.
 *
 * For example, if the profile sends notes 910001 and 910002, and the PHI
 * tagged 910002 and a note 900500 that has since aged out (text left out):
 *
 *   id      status              tag           date
 *   910002  IN_ATLAS            DISCIPLINARY  2026-04-02
 *   900500  NO_LONGER_IN_ATLAS  FACILITY      2023-06-10  (from its copy)
 *
 * @param notes - The resident's case notes as the profile sends them.
 * @param input - The report's Case Notes input, or undefined if the PHI has
 *   tagged nothing.
 */
export function resolveCaseNotes(
  notes: ParoleCaseNote[] | undefined,
  input: CaseNotesInput | undefined,
): ResolvedCaseNotes {
  return resolveSection(caseNotesConfig, notes, input);
}

/**
 * Says why a tagged note has left the profile. A note dated before the
 * profile's three years simply aged out. A newer one was struck out or
 * removed in Atlas, which the report marks "No longer in Atlas". Returns
 * undefined for a note still in the profile.
 *
 * @param note - The tagged note as resolveCaseNotes returned it.
 * @param today - The day to count the three years back from.
 */
export function caseNoteLeftAtlas(
  note: ResolvedCaseNote,
  today: Date = new Date(),
): "AGED_OUT" | "STRUCK_OUT" | undefined {
  if (note.status !== "NO_LONGER_IN_ATLAS") return undefined;
  const date = note.fields.date.value;
  if (date === null) return "STRUCK_OUT";
  const agedOutBefore = format(
    addDays(subYears(today, CASE_NOTE_YEARS), AGED_OUT_MARGIN_DAYS),
    "yyyy-MM-dd",
  );
  return date.slice(0, 10) < agedOutBefore ? "AGED_OUT" : "STRUCK_OUT";
}
