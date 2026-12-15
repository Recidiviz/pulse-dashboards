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

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import * as StoreProvider from "../../../../components/StoreProvider";
import { ParoleStore } from "../../../../ParoleStore/ParoleStore";
import { RootStore } from "../../../../RootStore";
import { PAROLE_SECTION_IDS } from "../../components/shared";
import { ParoleCaseProfile } from "../ParoleCaseProfile";

vi.mock("../../../../components/StoreProvider");
// The PDF/zip pipeline relies on jsPDF + html2canvas, which do not run under
// jsdom, so stub the generator and assert the card invokes it.
vi.mock("../../downloadParoleReport", () => ({
  downloadParoleReportZip: vi.fn(),
}));

const useRootStoreMock = vi.mocked(StoreProvider.useRootStore);

let rootStore: RootStore;

beforeEach(() => {
  // This page is tested against ParoleOfflineAPIClient's fixture data, and
  // the tenants it mocks below are real-data tenants now. Force offline mode
  // so ParoleStore keeps handing out the fixture client (see
  // ParoleAPIClient.ts). Stubbed per test because the config's `unstubEnvs`
  // resets env stubs before each one.
  vi.stubEnv("VITE_IS_OFFLINE", "true");
  rootStore = new RootStore();
  rootStore.tenantStore.currentTenantId = "US_CO";
  const paroleStore = new ParoleStore(rootStore);
  // mockImplementation (not mockReturnValue) so each call reads the current
  // currentTenantId live -- needed to simulate a tenant switch mid-test
  // without navigating to a new route.
  useRootStoreMock.mockImplementation(
    () =>
      ({
        paroleStore,
        currentTenantId: rootStore.tenantStore.currentTenantId,
        analyticsStore: rootStore.analyticsStore,
        // Idaho's profile reads these to decide whether to load a PHI report.
        firestoreStore: rootStore.firestoreStore,
        userStore: rootStore.userStore,
      }) as never,
  );
  vi.mocked(StoreProvider.useFeatureVariants).mockImplementation(function () {
    return rootStore.userStore.activeFeatureVariants;
  });
});

// The label and value in rows like "Total Violations: 6" are separate
// elements (the value is wrapped in a FactLabel span), so the default
// getByText match against a single node's own text never sees the full
// string. Match on textContent of the closest common ancestor instead,
// inspired by https://stackoverflow.com/a/68429756
function getByTextAcrossElements(text: string) {
  return screen.getByText((_, element) => {
    const elementHasText = element?.textContent === text;
    const childrenDontHaveText = Array.from(element?.children ?? []).every(
      (child) => child.textContent !== text,
    );
    return Boolean(elementHasText && childrenDontHaveText);
  });
}

// CaseProfileSidebar's "jump to section" nav repeats each section's heading
// text in its own button (e.g. "Attachments" appears as both a nav button and
// the section's SectionCardHeader), so a plain findByText/getByText match is
// ambiguous. Scope the match to non-button elements to get the section
// heading specifically.
function findSectionHeading(text: string) {
  return screen.findByText(
    (content, element) => content === text && element?.tagName !== "BUTTON",
  );
}

function renderAtPath(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/parole/case/:pseudonymizedId"
          element={<ParoleCaseProfile />}
        />
        <Route path="*" element={<ParoleCaseProfile />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ParoleCaseProfile", () => {
  it("renders a Back link that falls back to the docket", async () => {
    renderAtPath("/parole/case/45821");

    const link = await screen.findByRole("link", { name: /^back$/i });
    expect(link).toHaveAttribute("href", "/parole/docket");
  });

  it("renders NotFound when there is no pseudonymizedId in the route", () => {
    renderAtPath("/parole/case-missing-param");

    expect(screen.getByText("Oops Page Not Found")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /^back$/i }),
    ).not.toBeInTheDocument();
  });

  it("renders NotFound when no resident exists for the pseudonymizedId", async () => {
    renderAtPath("/parole/case/99999999");

    expect(await screen.findByText("Oops Page Not Found")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /^back$/i }),
    ).not.toBeInTheDocument();
  });

  describe("the identity/hearing info section", () => {
    it("renders the individual's identity, personal, hearing, and sentence info", async () => {
      renderAtPath("/parole/case/45821");

      expect(await screen.findByText("Anderson, Michael")).toBeInTheDocument();
      expect(screen.getByText("DOC-945821")).toBeInTheDocument();
      expect(
        getByTextAcrossElements("Incarcerated | Minimum"),
      ).toBeInTheDocument();
      expect(screen.getByText("Personal Details")).toBeInTheDocument();
      expect(screen.getByText("Male")).toBeInTheDocument();
      // Anderson's dob is exactly 40 years before "today" in the fixture, so
      // the computed age is stable regardless of which day the test runs.
      expect(screen.getByText("40")).toBeInTheDocument();
      expect(screen.getByText("Hearing Info")).toBeInTheDocument();
      expect(
        screen.getByText("Central State Correctional Facility"),
      ).toBeInTheDocument();
      expect(screen.getByText("Jennifer Martinez")).toBeInTheDocument();
      expect(screen.getByText("Sentence Info")).toBeInTheDocument();
      expect(
        screen.getByText("Parole Eligibility Date (PED)"),
      ).toBeInTheDocument();
      expect(
        screen.getByText("Mandatory Release Date (MRD)"),
      ).toBeInTheDocument();
    });

    it("renders the upcoming hearing date when a hearing is scheduled", async () => {
      renderAtPath("/parole/case/45821");

      expect(await screen.findByText("Hearing Date")).toBeInTheDocument();
      // The fixture's hearing date is relative to "today", so only assert
      // that a real date rendered in place of the "Not scheduled" fallback.
      expect(screen.queryByText("Not scheduled")).not.toBeInTheDocument();
    });

    it("renders 'Not scheduled' as the hearing date when there is no upcoming hearing", async () => {
      renderAtPath("/parole/case/59402");

      expect(await screen.findByText("Harris, Patricia")).toBeInTheDocument();
      expect(screen.getByText("Not scheduled")).toBeInTheDocument();
    });
  });

  describe("the section quick-nav", () => {
    // jsdom doesn't implement scrollIntoView, so CaseProfileSidebar's click
    // handler would throw without a stub. Assigning our own mock also lets
    // these tests assert which element it was called on.
    const scrollIntoViewMock = vi.fn();

    beforeEach(() => {
      scrollIntoViewMock.mockClear();
      Element.prototype.scrollIntoView = scrollIntoViewMock;
    });

    afterAll(() => {
      Reflect.deleteProperty(Element.prototype, "scrollIntoView");
    });

    // Order matches US_CO's configured section order, which the nav is meant
    // to mirror (see OBT-42664).
    const NAV_ITEMS: ReadonlyArray<[label: string, sectionId: string]> = [
      ["Offense & Criminal History", PAROLE_SECTION_IDS.offenseHistory],
      ["Risk Score Trajectory", PAROLE_SECTION_IDS.riskAssessment],
      [
        "Latest Risk and Needs Assessment",
        PAROLE_SECTION_IDS.riskAndNeedsAssessment,
      ],
      ["Program Participation", PAROLE_SECTION_IDS.programParticipation],
      ["Institutional Conduct History", PAROLE_SECTION_IDS.conductHistory],
      [
        "Community Supervision Plan",
        PAROLE_SECTION_IDS.communitySupervisionPlan,
      ],
    ];

    it.each(NAV_ITEMS)(
      "scrolls to the %s section when its quick-nav item is clicked",
      async (label, sectionId) => {
        const user = userEvent.setup();
        renderAtPath("/parole/case/45821");

        await findSectionHeading(label);
        await user.click(screen.getByRole("button", { name: label }));

        expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);
        expect(scrollIntoViewMock.mock.instances[0]).toBe(
          document.getElementById(sectionId),
        );
      },
    );

    // US_ID's two sections are titled differently from the defaults. Each nav
    // label has to follow its section card title, or the nav points at a
    // heading that reads differently.
    it.each([
      ["Offense Information", "Offense & Criminal History"],
      ["Institutional History", "Institutional Conduct History"],
    ])(
      "labels the US_ID quick-nav entry %s rather than the default %s",
      async (tenantLabel, defaultLabel) => {
        rootStore.tenantStore.currentTenantId = "US_ID";
        renderAtPath("/parole/case/45821");

        expect(
          await screen.findByRole("button", { name: tenantLabel }),
        ).toBeInTheDocument();
        expect(
          screen.queryByRole("button", { name: defaultLabel }),
        ).not.toBeInTheDocument();
      },
    );
  });

  describe("the conduct history section", () => {
    it("renders the violation summary and the most recent record", async () => {
      renderAtPath("/parole/case/45821");

      expect(
        await findSectionHeading("Institutional Conduct History"),
      ).toBeInTheDocument();
      // These counts are stable regardless of the current date -- they only
      // depend on how many fixture records exist, not on which are "recent".
      expect(
        getByTextAcrossElements("Total Violations: 6"),
      ).toBeInTheDocument();
      expect(getByTextAcrossElements("Class 1: 2")).toBeInTheDocument();
      expect(getByTextAcrossElements("Class 2: 2")).toBeInTheDocument();
      expect(getByTextAcrossElements("Class 3: 2")).toBeInTheDocument();

      // Dated the day the fixture loads, so it's always within the past
      // year and always visible without expanding older records.
      expect(
        screen.getByText("Refusal to Submit to Drug Test"),
      ).toBeInTheDocument();
      // Every Anderson fixture record shares this facility, so more than one
      // visible record card can render it -- assert it appears, not that it's
      // unique.
      expect(
        screen.getAllByText("Western State Prison").length,
      ).toBeGreaterThan(0);
    });

    it("re-hydrates with the new tenant's conduct data when the tenant changes without navigating away", async () => {
      const { rerender } = renderAtPath("/parole/case/45821");

      expect(
        await findSectionHeading("Institutional Conduct History"),
      ).toBeInTheDocument();
      expect(getByTextAcrossElements("Class 1: 2")).toBeInTheDocument();

      rootStore.tenantStore.currentTenantId = "US_ID";
      rerender(
        <MemoryRouter initialEntries={["/parole/case/45821"]}>
          <Routes>
            <Route
              path="/parole/case/:pseudonymizedId"
              element={<ParoleCaseProfile />}
            />
            <Route path="*" element={<ParoleCaseProfile />} />
          </Routes>
        </MemoryRouter>,
      );

      expect(
        await findSectionHeading("Institutional History"),
      ).toBeInTheDocument();
      expect(screen.getByText("Fighting")).toBeInTheDocument();
      expect(screen.queryByText("Class 1: 2")).not.toBeInTheDocument();
    });

    it("hides records older than a year until 'See Older Disciplinaries' is clicked", async () => {
      const user = userEvent.setup();
      renderAtPath("/parole/case/45821");

      // Dated 34 months before the fixture loads, so it's always well
      // outside the past year and always hidden until expanded.
      expect(
        await findSectionHeading("Institutional Conduct History"),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Possession of Contraband"),
      ).not.toBeInTheDocument();

      const toggle = screen.getByRole("button", {
        name: /see older disciplinaries/i,
      });
      expect(toggle).toHaveAttribute("aria-expanded", "false");

      await user.click(toggle);

      expect(toggle).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByText("Possession of Contraband")).toBeInTheDocument();
    });

    // US_CO shows 1 year behind a toggle; US_ID shows 3 with no toggle
    // (OBT-46623). Anderson's oldest fixture record is 34 months old, so it
    // falls outside CO's window but inside ID's.
    it("shows US_ID three years of records inline, with no toggle", async () => {
      rootStore.tenantStore.currentTenantId = "US_ID";
      renderAtPath("/parole/case/45821");

      expect(
        await findSectionHeading("Institutional History"),
      ).toBeInTheDocument();
      expect(screen.getByText("Possession of Contraband")).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /see older disciplinaries/i }),
      ).not.toBeInTheDocument();
    });

    // The V1 design drops this slot from Idaho's profile. The component stays
    // in the tree for a later version, but nothing renders it.
    it("omits US_ID's Disciplinary Facility Notes slot", async () => {
      rootStore.tenantStore.currentTenantId = "US_ID";
      renderAtPath("/parole/case/45821");

      expect(
        await findSectionHeading("Institutional History"),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Disciplinary Facility Notes"),
      ).not.toBeInTheDocument();
    });

    it("shows US_ID's STG affiliations in Institutional History", async () => {
      rootStore.tenantStore.currentTenantId = "US_ID";
      renderAtPath("/parole/case/45821");

      expect(
        await findSectionHeading("Institutional History"),
      ).toBeInTheDocument();
      expect(
        screen.getByText("Gang / Security Threat Group (STG)"),
      ).toBeInTheDocument();
      expect(
        screen.getByText("Northsiders; Westside Crew"),
      ).toBeInTheDocument();
    });

    it("omits the STG slot for US_CO", async () => {
      renderAtPath("/parole/case/45821");

      expect(
        await findSectionHeading("Institutional Conduct History"),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Gang / Security Threat Group (STG)"),
      ).not.toBeInTheDocument();
    });

    it("omits the facility notes slot for US_CO", async () => {
      renderAtPath("/parole/case/45821");

      expect(
        await findSectionHeading("Institutional Conduct History"),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Disciplinary Facility Notes"),
      ).not.toBeInTheDocument();
    });

    it("renders a clean-record empty state when there is no conduct history", async () => {
      renderAtPath("/parole/case/59402");

      expect(await screen.findByText("Harris, Patricia")).toBeInTheDocument();
      expect(
        screen.getByText("No Disciplinary Infractions"),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Total Violations:/)).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /see older disciplinaries/i }),
      ).not.toBeInTheDocument();
    });
  });

  describe("the risk score trajectory section", () => {
    it("defaults to US_CO's 'Entire CTAP Suite' aggregate view", async () => {
      renderAtPath("/parole/case/45821");

      expect(
        await findSectionHeading("Risk Score Trajectory"),
      ).toBeInTheDocument();
      // US_CO's riskAssessmentConfig limits the aggregate view to its
      // curated tool set (RT, SRT, PIT), not every tool with an assessment.
      const assessmentCount = screen.getByText("3 assessment types selected");
      expect(assessmentCount).toBeInTheDocument();
      // US_CO has a custom riskAssessmentConfig, so the aggregate view uses
      // its "Entire CTAP Suite" label instead of the default. Scoped to the
      // header (not the legend toggle, which shows the same label).
      expect(
        within(assessmentCount.parentElement as HTMLElement).getByText(
          "Entire CTAP Suite",
        ),
      ).toBeInTheDocument();
    });

    it("shows the score, assessment date, and risk pill for a selected assessment tool", async () => {
      const user = userEvent.setup();
      renderAtPath("/parole/case/45821");

      await findSectionHeading("Risk Score Trajectory");
      await user.click(screen.getByRole("button", { name: /^LSI/ }));

      expect(screen.getByText("31 / 54")).toBeInTheDocument();
      expect(
        screen.getByText("Subcategory Breakdown (Most recent assessment)"),
      ).toBeInTheDocument();
    });

    it("labels CARAS with the level the source recorded", async () => {
      const user = userEvent.setup();
      renderAtPath("/parole/case/45821");

      await findSectionHeading("Risk Score Trajectory");
      await user.click(screen.getByRole("button", { name: /^CARAS/ }));

      // Anderson's fixture CARAS factors are fixed inputs to the logistic
      // model, so this score is deterministic regardless of when the test
      // runs. The level beside it is the fixture's own, not derived from it.
      expect(screen.getByText("16 / 100")).toBeInTheDocument();
      // US_CO's custom riskAssessmentConfig suppresses the "-- {pct}%" badge
      // suffix, so only the level itself renders.
      expect(screen.getByText("Low Risk")).toBeInTheDocument();
      expect(screen.getByText("Assessed Apr 16, 2026")).toBeInTheDocument();
    });
  });

  describe("the risk and needs assessment section", () => {
    it("renders all 7 factor rows with their score and scale", async () => {
      renderAtPath("/parole/case/45821");

      expect(
        await findSectionHeading("Latest Risk and Needs Assessment"),
      ).toBeInTheDocument();

      // Scoped to the section's table, since plain "0"/"3" text could
      // otherwise collide with unrelated counts/dates elsewhere on the page.
      const table = within(screen.getByRole("table"));

      // Anderson's fixture (index 0) cycles score = (0 + factorIndex * 3) % 6
      // across the 7 factors, alternating Low (score 0) and Moderate (score 3).
      // Mental Health is the one factor whose score renders qualifier-suffixed
      // ("0/M") rather than as a plain number, matching its real eOMIS format.
      expect(table.getByText("Medical")).toBeInTheDocument();
      expect(table.getByText("Dental")).toBeInTheDocument();
      expect(table.getByText("Mental Health")).toBeInTheDocument();
      expect(table.getByText("ID")).toBeInTheDocument();
      expect(table.getByText("Sex Offender")).toBeInTheDocument();
      expect(table.getByText("Substance Abuse Rating")).toBeInTheDocument();
      expect(table.getByText("SOA-R Level")).toBeInTheDocument();
      expect(table.getAllByText("0")).toHaveLength(3);
      expect(table.getByText("0/M")).toBeInTheDocument();
      expect(table.getAllByText("3")).toHaveLength(3);
      expect(table.getAllByText("Low")).toHaveLength(4);
      expect(table.getAllByText("Moderate")).toHaveLength(3);
    });
  });

  describe("the program participation section", () => {
    it("starts with the DOC and Edovo panels closed", async () => {
      renderAtPath("/parole/case/45821");

      expect(
        await findSectionHeading("Program Participation"),
      ).toBeInTheDocument();

      for (const name of [
        "Completed Programs (2)",
        "Edovo Credit Programs (2)",
      ]) {
        expect(screen.getByRole("button", { name })).toHaveAttribute(
          "aria-expanded",
          "false",
        );
      }
    });

    it("renders only completed DOC and Edovo programs with their completion dates", async () => {
      const user = userEvent.setup();
      renderAtPath("/parole/case/45821");

      expect(
        await findSectionHeading("Program Participation"),
      ).toBeInTheDocument();
      await user.click(
        screen.getByRole("button", { name: "Completed Programs (2)" }),
      );
      await user.click(
        screen.getByRole("button", { name: "Edovo Credit Programs (2)" }),
      );

      expect(screen.getByText("Cognitive Behavioral Therapy")).toBeVisible();
      expect(screen.getByText("Substance Abuse Treatment")).toBeVisible();
      expect(
        screen.queryByText("Vocational Training - Welding"),
      ).not.toBeInTheDocument();
      expect(screen.queryByText("Anger Management")).not.toBeInTheDocument();

      expect(screen.getByText("Financial Literacy Basics")).toBeVisible();
      expect(screen.getByText("Resume Building Workshop")).toBeVisible();
      expect(
        screen.queryByText("Mindfulness and Stress Management"),
      ).not.toBeInTheDocument();
    });

    it("renders an empty state for a case with no programs on record", async () => {
      renderAtPath("/parole/case/59402");

      expect(
        await findSectionHeading("Program Participation"),
      ).toBeInTheDocument();
      expect(screen.getByText("Completed Programs (0)")).toBeInTheDocument();
      expect(
        screen.getByText("No completed DOC programs on record."),
      ).toBeInTheDocument();
      expect(screen.getByText("Edovo Credit Programs (0)")).toBeInTheDocument();
      expect(
        screen.getByText("No completed Edovo programs on record."),
      ).toBeInTheDocument();
    });
  });

  describe("the offense & criminal history section", () => {
    it("renders the current offense's facts", async () => {
      renderAtPath("/parole/case/45821");

      expect(
        await findSectionHeading("Offense & Criminal History"),
      ).toBeInTheDocument();
      // Every one of Anderson's fixture offenses shares this county, so more
      // than one offense box can render it -- assert it appears, not that
      // it's unique.
      expect(screen.getAllByText("Sangamon County").length).toBeGreaterThan(0);
      expect(screen.getByText("2021-CF-0489")).toBeInTheDocument();
      expect(screen.getByText("Class X Felony")).toBeInTheDocument();
      expect(screen.getByText("Armed Robbery")).toBeInTheDocument();
      expect(screen.getByText("8 years")).toBeInTheDocument();
      expect(
        screen.getByText(/Defendant entered convenience store with firearm/),
      ).toBeInTheDocument();
    });

    it("renders a banner when a victim was involved in the current offense", async () => {
      renderAtPath("/parole/case/45821");

      expect(await screen.findByText("Victim Enrolled")).toBeInTheDocument();
    });

    it("renders no victim banner when no victim was involved", async () => {
      renderAtPath("/parole/case/52903");

      await findSectionHeading("Offense & Criminal History");
      expect(screen.queryByText("Victim Enrolled")).not.toBeInTheDocument();
    });

    it("renders a banner when a victim is scheduled to attend the hearing", async () => {
      renderAtPath("/parole/case/45821");

      expect(
        await screen.findByText("Scheduled Victim Attendance"),
      ).toBeInTheDocument();
    });

    it("renders no victim-attending-hearing banner when none is scheduled", async () => {
      renderAtPath("/parole/case/52903");

      await findSectionHeading("Offense & Criminal History");
      expect(
        screen.queryByText("Scheduled Victim Attendance"),
      ).not.toBeInTheDocument();
    });

    it("renders the victim-attending-hearing banner above the victim-involved banner", async () => {
      renderAtPath("/parole/case/45821");

      const attendingHearingBanner = await screen.findByText(
        "Scheduled Victim Attendance",
      );
      const involvedBanner = await screen.findByText("Victim Enrolled");

      expect(
        attendingHearingBanner.compareDocumentPosition(involvedBanner) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("renders a card for each prior conviction", async () => {
      renderAtPath("/parole/case/45821");

      expect(await screen.findByText("Prior Convictions")).toBeInTheDocument();
      expect(screen.getByText("Second Degree Assault")).toBeInTheDocument();
      expect(screen.getByText("2018-CR-0532")).toBeInTheDocument();
      expect(screen.getByText("Theft")).toBeInTheDocument();
      expect(screen.getByText("2016-CR-0217")).toBeInTheDocument();
    });

    it("omits the prior convictions subsection when there are none", async () => {
      renderAtPath("/parole/case/52903");

      await findSectionHeading("Offense & Criminal History");
      expect(screen.queryByText("Prior Convictions")).not.toBeInTheDocument();
    });
  });

  describe("the community supervision plan section", () => {
    it("renders each plan entry's type, name (relationship), address, and recommended badge", async () => {
      renderAtPath("/parole/case/45821");

      expect(
        await findSectionHeading("Community Supervision Plan"),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "Regular Parole Plan - Planned Residence after Release",
        ),
      ).toBeInTheDocument();
      expect(screen.getByText("Robert Anderson (Father)")).toBeInTheDocument();
      expect(
        screen.getByText("412 Maple Ave, Denver, CO 80204"),
      ).toBeInTheDocument();
      expect(screen.getByText("YES (Favorable)")).toBeInTheDocument();
      expect(screen.getByText("Pending")).toBeInTheDocument();
    });

    it("renders the empty state when there is no community supervision plan on file", async () => {
      renderAtPath("/parole/case/551712");

      await findSectionHeading("Community Supervision Plan");
      expect(
        screen.getByText("No community supervision plan on file."),
      ).toBeInTheDocument();
    });
  });

  // The V1 design drops the PDF download for both tenants. DownloadReportCard
  // and downloadParoleReport still exist, unused, for the V2 designs.
  it.each(["US_ID", "US_CO"] as const)(
    "shows no download report card for %s",
    async (tenantId) => {
      rootStore.tenantStore.currentTenantId = tenantId;
      renderAtPath("/parole/case/45821");

      await screen.findByText("Anderson, Michael");
      expect(
        screen.queryByText("Download PHI Report and SDMF worksheet"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /^download report$/i }),
      ).not.toBeInTheDocument();
    },
  );
});
