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

import { addDays, format, parseISO, subDays } from "date-fns";

import {
  paroleCasesFixtureByState,
  paroleHearingsFixtureByState,
} from "~datatypes";

import {
  caseNoteReportRow,
  IdentifiedCaseNote,
  identifiedCaseNotes,
} from "../../src/ParoleStore/report/caseNotes";
import { hearingLabel } from "../../src/ParoleStore/report/hearingHistory";
import { programLabel } from "../../src/ParoleStore/report/programming";

// The first US_ID resident on the Parole docket fixture, so the report is for
// the same hearing the offline docket shows.
const [hearing] = paroleHearingsFixtureByState.US_ID;

const PHI_EMAIL = "phi@example.com";
const EDITED_AT = subDays(new Date(), 1);

// The offense whose sentencing date the PHI corrected, and the date Atlas has
// for it in the offline case fixture.
const CORRECTED_OFFENSE_ID = "900101";
const atlasSentencingDate = paroleCasesFixtureByState.US_ID[
  hearing.pseudonymizedId
].offenseHistory.offenses.find(
  (offense) => offense.id === CORRECTED_OFFENSE_ID,
)?.sentencingDate;
const correctedSentencingDate = atlasSentencingDate
  ? format(addDays(parseISO(atlasSentencingDate), 3), "yyyy-MM-dd")
  : "2022-11-21";

// The resident's case notes in the offline case fixture, which the report's
// Case Notes rows key on.
const caseNotes = identifiedCaseNotes(
  paroleCasesFixtureByState.US_ID[hearing.pseudonymizedId].caseNotes,
);

// The resident's held hearings in the offline case fixture, which the
// report's Hearing History rows key on.
const hearings =
  paroleCasesFixtureByState.US_ID[hearing.pseudonymizedId].hearingHistory ?? [];

/** Returns a hearing's label as the PHI's first edit to it saves it. */
function savedHearingLabel(externalId: string): string {
  const atlasHearing = hearings.find(
    (entry) => entry.externalId === externalId,
  );
  if (!atlasHearing) throw new Error(`No hearing ${externalId} in the fixture`);
  return hearingLabel(atlasHearing);
}

/** Returns a case note's row as tagging it saves the row. */
function taggedNote(
  note: IdentifiedCaseNote | undefined,
  tag: "FACILITY" | "DISCIPLINARY",
) {
  if (!note) throw new Error("Not enough case notes in the fixture");
  const { id, ...row } = caseNoteReportRow(note);
  return {
    [id]: {
      ...row,
      fields: {
        tag: { value: tag, updatedBy: PHI_EMAIL, updatedAt: EDITED_AT },
      },
    },
  };
}

// Tagged notes that have left the profile, which the report shows from
// their saved copies. One aged past three years. Atlas struck the other out.
const agedOutNote: IdentifiedCaseNote = {
  id: "aged-out",
  externalId: "909990",
  type: "Supervision Notes",
  contactTypes: ["Face to Face"],
  contactTypeCodes: ["FTF"],
  date: format(subDays(new Date(), 4 * 365), "yyyy-MM-dd"),
  body:
    "Met with the resident to review the case plan. Resident agreed to " +
    "enroll in the next available cognitive program.",
};
const struckOutNote: IdentifiedCaseNote = {
  id: "struck-out",
  externalId: "909991",
  type: "Facility Notes",
  contactTypes: ["Collateral"],
  contactTypeCodes: ["COLL"],
  date: format(subDays(new Date(), 200), "yyyy-MM-dd"),
  body:
    "Unit staff reported the resident missed two scheduled work shifts this " +
    "week.",
};

// The resident's programs in the offline case fixture, which the report's
// Programming rows key on.
const programs =
  paroleCasesFixtureByState.US_ID[hearing.pseudonymizedId].docPrograms;

function programFor(externalId: string) {
  const program = programs.find(
    (candidate) => candidate.externalId === externalId,
  );
  if (!program) throw new Error(`No program ${externalId} in the fixture`);
  return program;
}

// The waitlisted program, whose waitlist date the PHI moved two days later.
const WAITLISTED_PROGRAM = programFor("900204");
const correctedWaitlistDate = WAITLISTED_PROGRAM.referralDate
  ? format(addDays(parseISO(WAITLISTED_PROGRAM.referralDate), 2), "yyyy-MM-dd")
  : "2026-10-26";

/**
 * A US_ID PHI report in progress, for nx offline staff. Offline Parole cases
 * have no record id, so this keys the documents the way the residents
 * collection keys a record: the state code, then the resident's displayed id.
 */
export const paroleBoardReportsFixture = {
  recordId: `us_id_${hearing.displayId}`,
  reportId: "fixture_report",
  parent: {
    stateCode: "US_ID",
    activeReportId: "fixture_report",
    latestReport: {
      reportId: "fixture_report",
      status: "IN_PROGRESS",
      hearingDate: hearing.hearingDate,
    },
  },
  report: {
    stateCode: "US_ID",
    pseudonymizedId: hearing.pseudonymizedId,
    hearing: {
      hearingDate: hearing.hearingDate,
      hearingType: hearing.hearingType,
    },
    status: "IN_PROGRESS",
    createdBy: PHI_EMAIL,
    createdAt: EDITED_AT,
    updatedBy: PHI_EMAIL,
    updatedAt: EDITED_AT,
    sections: {
      offenseInformation: {
        fields: {
          psychologicalEvaluation: {
            value: "NONE",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
          victim: { value: "YES", updatedBy: PHI_EMAIL, updatedAt: EDITED_AT },
        },
        rows: {
          // Three days later than Atlas's date, so the card shows the PHI's.
          [CORRECTED_OFFENSE_ID]: {
            source: "ATLAS",
            atlasLabel: "Armed Robbery §18-6501, Case # 2021-CF-0489",
            fields: {
              sentencingDate: {
                value: correctedSentencingDate,
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
          // An offense that has since dropped out of Atlas, which stays on
          // the report under its saved label because the PHI dated it.
          "900099": {
            source: "ATLAS",
            atlasLabel: "Burglary §18-1401, Case # 2019-CF-0077",
            fields: {
              sentencingDate: {
                value: "2019-04-02",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
        },
      },
      pastActions: {
        fields: {},
        rows: {
          phi_1234567891011_a1b2c3d4: {
            source: "PHI",
            fields: {
              date: {
                value: "2012-03",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              notes: {
                value: "test note #1",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
          phi_1234567891012_e5f6a7b8: {
            source: "PHI",
            fields: {
              notes: {
                value: "no date row test",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
          phi_1234567891013_abcd1234: {
            source: "PHI",
            fields: {
              date: {
                value: "2023-04",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
        },
      },
      descriptionOfCrimes: {
        rows: {
          [CORRECTED_OFFENSE_ID]: {
            source: "ATLAS",
            atlasLabel: "Armed Robbery §18-6501, Case # 2021-CF-0489",
            fields: {
              description: {
                value:
                  "The resident showed a gas station clerk a handgun and " +
                  "demanded the cash in the register, then left with about " +
                  "$400.\n\nOfficers arrested them at home the next morning.",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              residentComments: {
                value:
                  "Says they were using methamphetamine daily at the time " +
                  "and needed money for it.",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
          // The same offense that dropped out of Atlas in Offense
          // Information, which stays here because the PHI described it.
          "900099": {
            source: "ATLAS",
            atlasLabel: "Burglary §18-1401, Case # 2019-CF-0077",
            fields: {
              description: {
                value: "Entered a closed business at night through a window.",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
        },
      },
      institutionalWorkHistory: {
        fields: {
          workHistory: {
            value:
              "Kitchen crew since 2024, promoted to lead cook in 2025. " +
              "Worked in the facility laundry before that.",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
        },
      },
      programming: {
        fields: {
          residentComments: {
            value:
              "Says they were enrolled in welding after a long wait and want " +
              "to finish it before release.",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
        },
        rows: {
          // A program the PHI renamed.
          "900203": {
            source: "ATLAS",
            atlasLabel: programLabel(programFor("900203")),
            fields: {
              program: {
                value: "Vocational Training - Welding I",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
          // A waitlist date the PHI corrected, which saved the status shown
          // with it.
          "900204": {
            source: "ATLAS",
            atlasLabel: programLabel(WAITLISTED_PROGRAM),
            fields: {
              date: {
                value: correctedWaitlistDate,
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              status: {
                value: "WAITLISTED",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
          // A program the PHI removed.
          "900202": {
            source: "ATLAS",
            atlasLabel: programLabel(programFor("900202")),
            removed: { by: PHI_EMAIL, at: EDITED_AT },
          },
          // A program the PHI dated that has since dropped out of Atlas.
          "900199": {
            source: "ATLAS",
            atlasLabel: "Welding Basics, Completed 08/14/2023",
            fields: {
              date: {
                value: "2023-08-16",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
          // A program the PHI added.
          phi_1793800000000_a1b2c3d4: {
            source: "PHI",
            fields: {
              program: {
                value: "Resume Writing",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              status: {
                value: "COMPLETED",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              date: {
                value: "2025-06-12",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
        },
      },
      disciplinaryReports: {
        fields: {
          residentComments: {
            value:
              "Says the most recent DOR started over a seat in the dayroom, " +
              "and that they've had no write-ups since.",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
        },
      },
      caseNotes: {
        rows: {
          ...taggedNote(caseNotes[1], "FACILITY"),
          ...taggedNote(caseNotes[3], "DISCIPLINARY"),
          ...taggedNote(agedOutNote, "FACILITY"),
          ...taggedNote(struckOutNote, "DISCIPLINARY"),
        },
      },
      securityThreatGroup: {
        fields: {
          residentComments: {
            value: "Denies any gang affiliation.",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
        },
      },
      healthAssessments: {
        fields: {
          physicalHealth: {
            value: "Managed hypertension, no mobility restrictions.",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
        },
      },
      criminalHistory: {
        fields: {
          detainersWarrantsNoContactOrders: {
            value:
              "No contact order with the victim, issued by Canyon County, " +
              "through 2030.",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
          prosecutorContact: {
            value: "CONTACTED_WITH_COMMENT",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
          prosecutorComment: {
            value:
              "The prosecutor's office opposes parole until the resident " +
              "completes the recommended programming.",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
        },
        rows: {
          phi_1793800000000_a1b2c3d4: {
            source: "PHI",
            fields: {
              date: {
                value: "2025-02-18",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              jurisdictionAndCaseNumber: {
                value: "Canyon County, Idaho\nCR25-08-1142",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              crime: {
                value:
                  "1) Robbery (F)\n2) Unlawful Possession of a Firearm (F)",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              disposition: {
                value:
                  "1) 6 months fixed, 9 years 6 months indeterminate\n" +
                  "2) 5 years fixed, concurrent",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
          phi_1793800060000_e5f6a7b8: {
            source: "PHI",
            fields: {
              date: {
                value: "2011-06-30",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              jurisdictionAndCaseNumber: {
                value: "Ada County, Idaho\nCR11-06-0877",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              crime: {
                value: "Petit Theft",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              disposition: {
                value: "Fines and fees, 1 year probation",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
          phi_1793800120000_c9d0e1f2: {
            source: "PHI",
            fields: {
              crime: {
                value: "Escape (F)",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
        },
      },
      personalHistory: {
        fields: {
          socialHistory: {
            value:
              "Grew up in a small farming town, the second of four children. " +
              "The family moved twice before the resident finished middle " +
              "school.",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
          education: {
            value:
              "Left high school in the 11th grade and earned a GED while " +
              "incarcerated.",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
          residentComments: {
            value:
              "Says they want to keep going to group meetings after release.",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
        },
        rows: {
          phi_1793800000000_a1b2c3d4: {
            source: "PHI",
            fields: {
              substance: {
                value: "Alcohol",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              ageOfFirstUse: {
                value: 15,
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              lastUse: {
                value: "2023-10",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              heaviestUse: {
                value: "Most weekends, for several years",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
          phi_1793800060000_e5f6a7b8: {
            source: "PHI",
            fields: {
              substance: {
                value: "Methamphetamine",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              ageOfFirstUse: {
                value: 19,
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
        },
      },
      hearingHistory: {
        rows: {
          // Atlas's outcome, which the PHI reworded.
          "930003": {
            source: "ATLAS",
            atlasLabel: savedHearingLabel("930003"),
            fields: {
              outcome: {
                value:
                  "Parole granted, to release on the tentative parole date",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
          // A Board decision that only scheduled a hearing, which the PHI
          // took off the report.
          "930002": {
            source: "ATLAS",
            atlasLabel: savedHearingLabel("930002"),
            removed: { by: PHI_EMAIL, at: EDITED_AT },
          },
          // A hearing that has since dropped out of Atlas, which stays on the
          // report under its saved label because the PHI corrected it.
          "930099": {
            source: "ATLAS",
            atlasLabel: "6/2016, Regular Hearing, Parole denied",
            fields: {
              outcome: {
                value: "Parole denied, passed to the full term release date",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
          // A hearing Atlas doesn't list, which the PHI added.
          phi_1793800120000_c9d0e1f2: {
            source: "PHI",
            fields: {
              date: {
                value: "2017-08",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              hearingType: {
                value: "Self-Initiated Parole Reconsideration",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
              outcome: {
                value: "Denied",
                updatedBy: PHI_EMAIL,
                updatedAt: EDITED_AT,
              },
            },
          },
        },
      },
      communityReentryPlan: {
        fields: {
          housing: {
            value:
              "Plans to live with a sibling in town. The sibling confirmed " +
              "the room is available, and no one else in the home is on " +
              "supervision.",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
          employment: {
            value:
              "Has an offer to return to a former job at a warehouse, " +
              "starting the week after release.",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
        },
      },
      summary: {
        fields: {
          summary: {
            value:
              "The interview took place in the facility's visiting room, with " +
              "no third party present. The resident was cooperative and " +
              "answered every question, and spoke about the offense with " +
              "remorse.\n\n" +
              "They completed two programs since their last hearing and plan " +
              "to live with family after release.",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
          fourthAmendmentWaiver: {
            value: "YES",
            updatedBy: PHI_EMAIL,
            updatedAt: EDITED_AT,
          },
        },
      },
    },
  },
};
