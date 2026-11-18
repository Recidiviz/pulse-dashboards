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

import {
  getRelativePath,
  INSIGHTS_PATHS,
  InsightsPage,
  paroleUrl,
  WORKFLOWS_PATHS,
  WorkflowsPage,
  workflowsUrl,
} from "../views";

describe("getRelativePath", () => {
  const WORKFLOWS_RELATIVE_PATHS: Record<WorkflowsPage | "workflows", string> =
    {
      opportunityClients: `/:opportunityTypeUrl`,
      opportunityAction: `/:opportunityTypeUrl/:justiceInvolvedPersonId/:opportunityPseudoId`,
      home: `/home`,
      opportunities: `/opportunities`,
      tasks: `/tasks`,
      tasksRoutePlanner: `/tasks/route-planner`,
      workflows: "",
      milestones: `/milestones`,
      clients: `/clients`,
      residents: `/residents`,
      clientProfile: `/clients/:justiceInvolvedPersonId`,
      residentProfile: `/residents/:justiceInvolvedPersonId`,
      rna: `/rna`,
      rnaSingleResidentResults: `/rna/:justiceInvolvedPersonId`,
      pastClassification: `/residents/:justiceInvolvedPersonId/classifications/:classificationId`,
    };

  test.each([...Object.keys(WORKFLOWS_PATHS)])(
    "it returns the relative path for workflows",
    (routeName) => {
      expect(
        getRelativePath(WORKFLOWS_PATHS[routeName as WorkflowsPage]),
      ).toEqual(WORKFLOWS_RELATIVE_PATHS[routeName as WorkflowsPage]);
    },
  );

  const INSIGHTS_RELATIVE_PATHS = {
    supervision: `/supervision`,
    supervisionOnboarding: `/supervision/onboarding`,
    supervisionSupervisorsList: `/supervision/supervisors-list`,
    supervisionSupervisor: `/supervision/supervisor/:supervisorPseudoId`,
    supervisionSupervisorOpportunity: `/supervision/supervisor/:supervisorPseudoId/opportunity/:opportunityTypeUrl`,
    supervisionSupervisorOpportunityForm: `/supervision/supervisor/:supervisorPseudoId/opportunity/:opportunityTypeUrl/:clientPseudoId/:opportunityPseudoId`,
    supervisionStaff: `/supervision/staff/:officerPseudoId`,
    supervisionStaffMetric: `/supervision/staff/:officerPseudoId/outcome/:metricId`,
    supervisionClientDetail: `/supervision/staff/:officerPseudoId/outcome/:metricId/client/:clientPseudoId/:outcomeDate`,
    supervisionOpportunity: `/supervision/staff/:officerPseudoId/opportunity/:opportunityTypeUrl`,
    supervisionOpportunityForm: `/supervision/staff/:officerPseudoId/opportunity/:opportunityTypeUrl/:clientPseudoId/:opportunityPseudoId`,
  };

  test.each([...Object.keys(INSIGHTS_PATHS)])(
    "it returns the relative path for insights",
    (routeName) => {
      expect(
        getRelativePath(INSIGHTS_PATHS[routeName as InsightsPage]),
      ).toEqual(INSIGHTS_RELATIVE_PATHS[routeName as InsightsPage]);
    },
  );
});

describe("workflowsUrl", () => {
  it("fills in the past classification path", () => {
    expect(
      workflowsUrl("pastClassification", {
        justiceInvolvedPersonId: "PSEUDO-1",
        classificationId: "form-1",
      }),
    ).toEqual("/workflows/residents/PSEUDO-1/classifications/form-1");
  });
});

describe("paroleUrl", () => {
  it("returns the docket path", () => {
    expect(paroleUrl("docket")).toEqual("/parole/docket");
  });

  it("returns the kebab-case Public Calendar path", () => {
    expect(paroleUrl("publicCalendar")).toEqual("/parole/public-calendar");
  });

  it("substitutes pseudonymizedId into the case profile path", () => {
    expect(paroleUrl("caseProfile", { pseudonymizedId: "DOC-45821" })).toEqual(
      "/parole/case/DOC-45821",
    );
  });
});
