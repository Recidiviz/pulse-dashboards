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

import {
  ParoleBoardReport,
  ParoleCase,
  paroleCasesFixtureByState,
} from "~datatypes";

import StyledToaster from "../../../../components/StyledToaster";
import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { resolveReportSections } from "../../../../ParoleStore/report/reportSections";
import type { ParoleConfig } from "../../../models/types";
import {
  ParoleSectionCard,
  ParoleSectionTitle,
} from "../ParoleCaseProfileStyles";
import { useLocalReportPresenter } from "./__fixtures__/localReportPresenter";
import { institutionalHistoryReport } from "./institutionalHistoryReport";
import { ReportLongTextField } from "./report/ReportLongTextField";
import { usIdReportAtlasData } from "./reportAtlasData";
import { UsIdDisciplinaryReportsSection } from "./UsIdDisciplinaryReportsSection";
import { UsIdHealthAndAssessmentsSection } from "./UsIdHealthAndAssessmentsSection";
import { UsIdProgrammingReportSection } from "./UsIdProgrammingReportSection";
import { UsIdStgSection } from "./UsIdStgSection";

// Required by the custom CSF indexer. Title auto-derives from the file path.
export default {};

type Sections = ParoleBoardReport["sections"];

// The parts of Idaho's paroleConfig the subsections read. The examples can't
// import the tenant config, because it loads the app's root store.
const CONFIG: ParoleConfig = {
  docketConfig: { columns: [] },
  conductHistoryConfig: {
    classificationColors: {
      "Class A": "BROWN",
      "Class B": "GOLD",
      "Class C": "TEAL",
    },
    visibleYears: 3,
  },
  riskAssessmentConfig: {
    tools: ["LSIR", "VRAG", "STATIC_99", "STABLE"],
    aggregateView: {
      label: "All",
      tools: ["LSIR", "VRAG", "STATIC_99", "STABLE"],
    },
  },
};

// The first US_ID case in the offline fixtures, which has programs, DORs, an
// STG affiliation, and assessments on file.
const CASE = Object.values(paroleCasesFixtureByState.US_ID)[0];

// A case with nothing in Atlas for the Programming, DORs, Gang/STG, or
// Health and Assessments subsections.
const NOTHING_IN_ATLAS: ParoleCase = {
  ...CASE,
  docPrograms: [],
  conductHistory: [],
  stg: undefined,
  riskAssessments: [],
  riskAndNeedsFactors: [],
};

const phiValue = <T,>(value: T) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date("2026-11-18T15:00:00Z"),
});

const FILLED_IN: Sections = {
  institutionalWorkHistory: {
    fields: {
      workHistory: phiValue(
        "Kitchen crew since 2024, promoted to lead cook in 2025. Worked in " +
          "the facility laundry before that.",
      ),
    },
  },
  programming: {
    fields: {
      residentComments: phiValue(
        "Wants to finish the welding program before release.",
      ),
    },
  },
  disciplinaryReports: {
    fields: {
      residentComments: phiValue(
        "Says the most recent DOR started over a seat in the dayroom, and " +
          "that they've had no write-ups since.",
      ),
    },
  },
  securityThreatGroup: {
    fields: { residentComments: phiValue("Denies any gang affiliation.") },
  },
  healthAssessments: {
    fields: {
      physicalHealth: phiValue(
        "Managed hypertension, no mobility restrictions.",
      ),
    },
  },
};

/**
 * The parts of the Institutional History card that show the PHI report, built
 * by institutionalHistoryReport as the case profile builds them, and backed by
 * local state so the boxes save as they would against the report.
 *
 * It leaves out the card's Case Notes list, which can't render here because
 * its filter loads the app's root store.
 */
function InstitutionalHistory({
  mode,
  caseDetail = CASE,
  startingSections = {},
}: {
  mode: ParoleBoardReportMode;
  caseDetail?: ParoleCase;
  startingSections?: Sections;
}) {
  const presenter = useLocalReportPresenter(startingSections);
  const report = institutionalHistoryReport(
    mode,
    resolveReportSections(
      usIdReportAtlasData(caseDetail, CONFIG),
      presenter.report.sections,
    ),
    presenter,
  );
  // resolveReportSections resolves every section, so this never happens.
  if (!report) return null;

  return (
    <div style={{ width: 1000, padding: 24 }}>
      <ParoleSectionCard>
        <ParoleSectionTitle>Institutional History</ParoleSectionTitle>
        <ReportLongTextField
          mode={mode}
          label="Institutional Work History"
          value={report.workHistory.fields.workHistory.value}
          onSave={report.onSaveWorkHistory}
          maxLength={1000}
          placeholder="Enter notes"
        />
        <UsIdProgrammingReportSection mode={mode} {...report.programming} />
        <UsIdDisciplinaryReportsSection
          conductHistory={caseDetail.conductHistory}
          conductClassificationColors={
            CONFIG.conductHistoryConfig.classificationColors
          }
          report={{ mode, ...report.disciplinaryReports }}
        />
        <UsIdStgSection
          stg={caseDetail.stg}
          report={{ mode, ...report.securityThreatGroup }}
        />
        <UsIdHealthAndAssessmentsSection
          riskAssessments={caseDetail.riskAssessments}
          riskAndNeedsFactors={caseDetail.riskAndNeedsFactors}
          tools={CONFIG.riskAssessmentConfig?.tools ?? []}
          report={{ mode, ...report.healthAssessments }}
        />
      </ParoleSectionCard>
      <StyledToaster />
    </div>
  );
}

export const EditMode = () => (
  <InstitutionalHistory mode="EDIT" startingSections={FILLED_IN} />
);

export const EmptyBoxes = () => <InstitutionalHistory mode="EDIT" />;

export const NothingInAtlas = () => (
  <InstitutionalHistory mode="EDIT" caseDetail={NOTHING_IN_ATLAS} />
);

export const ReadMode = () => (
  <InstitutionalHistory mode="READ" startingSections={FILLED_IN} />
);
