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
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Timestamp } from "firebase/firestore";
import { MemoryRouter } from "react-router-dom";
import tk from "timekeeper";

import {
  PAROLE_BOARD_REPORT_SNAPSHOT_MANIFEST_ID,
  ParoleBoardReport,
  paroleCasesFixtureByState,
} from "~datatypes";

import * as StoreProvider from "../../../../components/StoreProvider";
import { completeReport } from "../../../../ParoleStore/report/__fixtures__/completeReport";
import {
  caseNoteReportRow,
  identifiedCaseNotes,
} from "../../../../ParoleStore/report/caseNotes";
import { programLabel } from "../../../../ParoleStore/report/programming";
import { resolveReportSections } from "../../../../ParoleStore/report/reportSections";
import { reportSnapshots } from "../../../../ParoleStore/report/reportSnapshots";
import { missingRequiredFields } from "../../../../ParoleStore/report/requiredFields";
import { RootStore } from "../../../../RootStore";
import US_ID_CONFIG from "../../../../tenants/US_ID";
import { PAROLE_SECTION_IDS } from "../../components/shared";
import {
  AUTOSAVE_FAILED_MESSAGE,
  MISSING_VALUE_TEXT,
} from "../../components/US_ID/report/constants";
import { usIdReportAtlasData } from "../../components/US_ID/reportAtlasData";
import { UsIdParoleCaseProfile } from "../UsIdParoleCaseProfile";

// The parole case fixture dates its records relative to today
// as soon as it's imported, so this freeze has to run first
await vi.hoisted(async () => {
  const { default: timekeeper } = await import("timekeeper");
  timekeeper.freeze(new Date(2026, 11, 10));
});

afterAll(() => {
  tk.reset();
});

vi.mock("../../../../components/StoreProvider");

// No signed-in user, so the profile reads no PHI report and shows today's
// sections.
beforeEach(() => {
  vi.mocked(StoreProvider.useRootStore).mockReturnValue(new RootStore());
  // Reads the variants of whichever root store a test mocks.
  vi.mocked(StoreProvider.useFeatureVariants).mockImplementation(
    () => StoreProvider.useRootStore().userStore.activeFeatureVariants,
  );
});

const CASE = {
  ...Object.values(paroleCasesFixtureByState.US_ID)[0],
  alerts: [{ type: "Security", description: "Keep Separate" }],
  hearingHistory: [
    {
      hearingDate: "2018-01-15",
      hearingType: "Regular Hearing",
      hearingDecision: "Parole granted",
    },
  ],
};

// The nav list and the SectionAnchors are two separate lists in the same
// file, so an entry can drift to an id that nothing renders.
const NAV_LABELS = [
  "Offense Information",
  "Institutional History",
  "Hearing History",
];

describe("UsIdParoleCaseProfile", () => {
  // jsdom doesn't implement scrollIntoView. scrollToSection is a no-op when
  // no element carries the id, so a call proves the anchor is really there.
  const scrollIntoViewMock = vi.fn();

  beforeEach(() => {
    scrollIntoViewMock.mockClear();
    Element.prototype.scrollIntoView = scrollIntoViewMock;
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={CASE}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
  });

  afterAll(() => {
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  });

  it.each(NAV_LABELS)("scrolls to a real section for %s", async (label) => {
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: label }));

    expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);
  });

  // The V1 design drops the PDF download; DownloadReportCard still exists,
  // unused, for the V2 designs.
  it("offers no report download", () => {
    expect(
      screen.queryByRole("button", { name: /download/i }),
    ).not.toBeInTheDocument();
  });

  it("shows no sentencing dates or Case Details with usIdParoleBoardReports off", () => {
    expect(screen.queryByText("Sentencing Date")).not.toBeInTheDocument();
    expect(screen.queryByText("Case Details")).not.toBeInTheDocument();
  });

  it("says nothing about auto-saving with usIdParoleBoardReports off", () => {
    expect(screen.queryByText(/auto-saved/)).not.toBeInTheDocument();
  });

  it("shows no alerts with usIdParoleBoardReports off", () => {
    expect(
      screen.queryByRole("list", { name: "Alerts" }),
    ).not.toBeInTheDocument();
  });

  it("shows no Institutional History boxes with usIdParoleBoardReports off", () => {
    expect(
      screen.queryByText("Institutional Work History"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Resident's Comments")).not.toBeInTheDocument();
    expect(screen.queryByText("Physical")).not.toBeInTheDocument();
  });
});

describe("UsIdParoleCaseProfile when the PHI report fails to load", () => {
  // A PHI with the report's feature variant on, whose reports Firestore
  // refuses to read.
  beforeEach(() => {
    const reportsForResident = {
      hydrationState: {
        status: "failed",
        error: new Error("permission denied"),
      },
      hydrate: vi.fn(),
      unsubscribe: vi.fn(),
    };
    vi.mocked(StoreProvider.useRootStore).mockReturnValue({
      firestoreStore: {
        buildParoleBoardReportsForResidentSubscription: () =>
          reportsForResident,
      },
      userStore: {
        activeFeatureVariants: { usIdParoleBoardReports: {} },
        canEditParoleBoardReports: true,
      },
    } as unknown as RootStore);
  });

  it("shows today's sections under a banner", async () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{ ...CASE, recordId: "us_id_000001" }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn’t load the PHI report",
    );
    for (const label of NAV_LABELS) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
    expect(screen.getByText("Parole granted")).toBeInTheDocument();
  });
});

describe("UsIdParoleCaseProfile without hearing history", () => {
  it("still shows the Hearing History section, with its empty state", () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{ ...CASE, hearingHistory: [] }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("button", { name: "Hearing History" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No hearing history on record"),
    ).toBeInTheDocument();
  });
});

describe("UsIdParoleCaseProfile with the PHI report", () => {
  // The report's sections sit among today's sections, so the nav has to
  // place each entry where its section renders.
  const REPORT_NAV_LABELS = [
    "Offense Information",
    "Past Actions",
    "Description of Crime(s)",
    "Institutional History",
    "Criminal History",
    "Personal History",
    "Hearing History",
    "Community Reentry Plan",
    "Summary",
  ];

  // Records the element each nav entry scrolls to. jsdom doesn't implement
  // scrollIntoView.
  let scrolledTo: Element[];
  let setParoleBoardReportFieldValue: ReturnType<typeof vi.fn>;
  let setParoleBoardReportRowValues: ReturnType<typeof vi.fn>;
  let setParoleBoardReportSignature: ReturnType<typeof vi.fn>;

  // A PHI with the report's feature variant on, for a resident with no report
  // yet, so the profile shows an empty report to edit.
  beforeEach(() => {
    scrolledTo = [];
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolledTo.push(this);
    };
    const reportsForResident = {
      hydrationState: { status: "hydrated" },
      data: undefined,
      hydrate: vi.fn(),
      unsubscribe: vi.fn(),
    };
    setParoleBoardReportFieldValue = vi.fn().mockResolvedValue(undefined);
    setParoleBoardReportRowValues = vi.fn().mockResolvedValue(undefined);
    setParoleBoardReportSignature = vi.fn().mockResolvedValue(undefined);
    vi.mocked(StoreProvider.useRootStore).mockReturnValue({
      firestoreStore: {
        buildParoleBoardReportsForResidentSubscription: () =>
          reportsForResident,
        getOrCreateActiveParoleBoardReport: vi
          .fn()
          .mockResolvedValue("new_report"),
        setParoleBoardReportFieldValue,
        setParoleBoardReportRowValues,
        setParoleBoardReportSignature,
      },
      userStore: {
        activeFeatureVariants: { usIdParoleBoardReports: {} },
        canEditParoleBoardReports: true,
      },
    } as unknown as RootStore);
  });

  afterAll(() => {
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  });

  it("lists the report's sections in the nav in the order they render", async () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
    await screen.findByRole("button", { name: "Personal History" });

    const follows = (earlier: Element, later: Element) =>
      !!(
        earlier.compareDocumentPosition(later) &
        Node.DOCUMENT_POSITION_FOLLOWING
      );
    const navButtons = REPORT_NAV_LABELS.map((label) =>
      screen.getByRole("button", { name: label }),
    );
    navButtons.forEach((button) => fireEvent.click(button));

    expect(scrolledTo).toHaveLength(REPORT_NAV_LABELS.length);
    navButtons.slice(1).forEach((button, i) => {
      expect(follows(navButtons[i], button)).toBe(true);
      expect(follows(scrolledTo[i], scrolledTo[i + 1])).toBe(true);
    });
  });

  it("says the PHI's progress is auto-saved under the nav", async () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{ ...CASE, recordId: "us_id_000001" }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText("Exit any time, your progress is auto-saved."),
    ).toBeInTheDocument();
  });

  it("does not show a last edited by label until the report has been updated", async () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{ ...CASE, recordId: "us_id_000001" }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    expect(
      screen.queryByText("Last edited by:", { exact: false }),
    ).not.toBeInTheDocument();
  });

  it("lists the resident's alerts in the sidebar", async () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{ ...CASE, recordId: "us_id_000001" }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    const alerts = await screen.findByRole("list", { name: "Alerts" });
    expect(within(alerts).getByText("Keep Separate")).toBeInTheDocument();
  });

  it("renders the publish header only after clicking the review button", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{ ...CASE, recordId: "us_id_000001" }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
    await screen.findByRole("button", { name: "Personal History" });

    const reviewButton = screen.getByRole("button", { name: "Review Report" });

    expect(
      screen.queryByText("Complete all sections to download report."),
    ).not.toBeInTheDocument();

    await user.click(reviewButton);
    expect(
      screen.getByText("Complete all sections to download report."),
    ).toBeInTheDocument();

    const publishAnchor = container.querySelector("#publish-report-section");
    expect(publishAnchor).not.toEqual(null);
    expect(scrolledTo).toContainEqual(publishAnchor);
  });

  it("only renders the 'continue editing' button after clicking the review button", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{ ...CASE, recordId: "us_id_000001" }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
    await screen.findByRole("button", { name: "Personal History" });

    const reviewButton = screen.getByRole("button", { name: "Review Report" });

    expect(
      screen.queryByRole("button", { name: "Continue Editing" }),
    ).not.toBeInTheDocument();

    await user.click(reviewButton);
    expect(
      screen.getByRole("button", { name: "Continue Editing" }),
    ).toBeInTheDocument();

    const publishAnchor = container.querySelector("#publish-report-section");
    expect(publishAnchor).not.toEqual(null);
    expect(scrolledTo).toContainEqual(publishAnchor);
  });

  it("disables Publish Report while the report is missing required fields", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{ ...CASE, recordId: "us_id_000001" }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
    await screen.findByRole("button", { name: "Personal History" });

    const reviewButton = screen.getByRole("button", { name: "Review Report" });
    await user.click(reviewButton);

    const publishButton = screen.getByRole("button", {
      name: "Publish Report",
    });
    expect(publishButton).toBeDisabled();
  });

  it("does not show the sign card until review mode is enabled", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{ ...CASE, recordId: "us_id_000001" }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
    await screen.findByRole("button", { name: "Personal History" });

    const reviewButton = screen.getByRole("button", { name: "Review Report" });

    expect(screen.queryByText("Signature")).not.toBeInTheDocument();

    await user.click(reviewButton);
    expect(screen.queryByText("Signature")).toBeInTheDocument();
  });

  it("blocks the sign button until the inputs have value", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{ ...CASE, recordId: "us_id_000001" }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
    await screen.findByRole("button", { name: "Personal History" });

    const reviewButton = screen.getByRole("button", { name: "Review Report" });
    await user.click(reviewButton);

    const signButton = screen.getByRole("button", {
      name: "Sign",
    });
    expect(signButton).toBeDisabled();

    const nameInput = screen.getByLabelText("Investigator Signature");

    await user.type(nameInput, "test-name");

    expect(signButton).not.toBeDisabled();
  });

  it("calls to firestore with the correct values when signing the report", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{ ...CASE, recordId: "us_id_000001" }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
    await screen.findByRole("button", { name: "Personal History" });

    const reviewButton = screen.getByRole("button", { name: "Review Report" });
    await user.click(reviewButton);

    const signButton = screen.getByRole("button", {
      name: "Sign",
    });

    const nameInput = screen.getByLabelText("Investigator Signature");

    await user.type(nameInput, "test-name");

    await user.click(signButton);

    expect(setParoleBoardReportSignature).toHaveBeenCalledWith(
      {
        recordId: "us_id_000001",
        reportId: "new_report",
      },
      "test-name",
      "PHI",
    );
  });

  it("shows every section read-only in review mode", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
    await screen.findByLabelText("Institutional Work History");
    expect(screen.getAllByRole("textbox").length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Review Report" }));

    // The Signature card's boxes sit below the report's sections.
    const sections = container.querySelector(
      "#publish-report-section",
    ) as HTMLElement;
    expect(within(sections).queryAllByRole("textbox")).toEqual([]);
    expect(
      screen.queryByRole("button", { name: "Victim: Select" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Sentencing Date: / }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Facility Notes" }),
    ).not.toBeInTheDocument();
  });

  it("marks each missing required field Missing in review mode", async () => {
    const user = userEvent.setup();
    const caseDetail = {
      ...CASE,
      recordId: "us_id_000001",
      hearingDate: "2026-12-01",
    };
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={caseDetail}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
    await screen.findByLabelText("Institutional Work History");
    expect(screen.queryByText("Missing")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Review Report" }));

    // The unsigned report's name and title share one marker, under the
    // Signature heading.
    const atlas = usIdReportAtlasData(caseDetail, US_ID_CONFIG.paroleConfig);
    const missing = missingRequiredFields(
      resolveReportSections(atlas, undefined),
      undefined,
      atlas.hasTaggableCaseNotes,
    );
    const outsideSignature = missing.filter(
      (field) => field.section !== "signature",
    );
    expect(outsideSignature.length).toBeGreaterThan(0);
    expect(screen.getAllByText("Missing")).toHaveLength(
      outsideSignature.length + 1,
    );
    // Gang/STG's comments are optional, so an empty box shows the usual
    // missing-value text.
    const stg = screen.getByText("Gang / Security Threat Group (STG)")
      .parentElement as HTMLElement;
    expect(within(stg).getByText(MISSING_VALUE_TEXT)).toBeInTheDocument();
    expect(within(stg).queryByText("Missing")).not.toBeInTheDocument();
  });

  it("returns to editing from Continue Editing button", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
    await screen.findByLabelText("Institutional Work History");

    await user.click(screen.getByRole("button", { name: "Review Report" }));
    await user.click(screen.getByRole("button", { name: "Continue Editing" }));

    expect(
      screen.queryByRole("button", { name: "Publish Report" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByLabelText("Institutional Work History"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Continue Editing" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review Report" })).toBeEnabled();
  });

  it("shows each instant offense's sentencing date", async () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{ ...CASE, recordId: "us_id_000001" }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    expect(await screen.findAllByText("Sentencing Date")).toHaveLength(
      CASE.offenseHistory.offenses.length,
    );
  });

  it("saves the Case Details answer the PHI picks to the report", async () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "Victim: Select" }),
    );
    // Summary's waiver menu also has a Yes.
    fireEvent.click(
      within(screen.getByRole("menu", { name: "Victim" })).getByText("Yes"),
    );

    await waitFor(() =>
      expect(setParoleBoardReportFieldValue).toHaveBeenCalledWith(
        { recordId: "us_id_000001", reportId: "new_report" },
        "offenseInformation",
        "victim",
        "YES",
      ),
    );
  });

  it("saves the Institutional Work History the PHI types to the report", async () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    const box = await screen.findByLabelText("Institutional Work History");
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "Kitchen crew since 2024." } });
    fireEvent.blur(box);

    await waitFor(() =>
      expect(setParoleBoardReportFieldValue).toHaveBeenCalledWith(
        { recordId: "us_id_000001", reportId: "new_report" },
        "institutionalWorkHistory",
        "workHistory",
        "Kitchen crew since 2024.",
      ),
    );
  });

  it("saves the resident's comments on their programming, DORs, and Gang/STG, and the Physical notes, to their sections", async () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
    await screen.findByLabelText("Institutional Work History");

    const institutionalHistory = document.getElementById(
      PAROLE_SECTION_IDS.institutionalHistory,
    ) as HTMLElement;
    const type = (box: HTMLElement, text: string) => {
      fireEvent.focus(box);
      fireEvent.change(box, { target: { value: text } });
      fireEvent.blur(box);
    };
    // The boxes run Programming, DORs, then Gang/STG in the card.
    const [programmingComments, dorComments, stgComments] = within(
      institutionalHistory,
    ).getAllByLabelText("Resident's Comments");
    type(programmingComments, "Wants to finish welding.");
    type(dorComments, "Says it was self-defense.");
    type(stgComments, "Denies any affiliation.");
    type(screen.getByLabelText("Physical"), "Managed hypertension.");

    const report = { recordId: "us_id_000001", reportId: "new_report" };
    await waitFor(() => {
      expect(setParoleBoardReportFieldValue).toHaveBeenCalledWith(
        report,
        "programming",
        "residentComments",
        "Wants to finish welding.",
      );
      expect(setParoleBoardReportFieldValue).toHaveBeenCalledWith(
        report,
        "disciplinaryReports",
        "residentComments",
        "Says it was self-defense.",
      );
      expect(setParoleBoardReportFieldValue).toHaveBeenCalledWith(
        report,
        "securityThreatGroup",
        "residentComments",
        "Denies any affiliation.",
      );
      expect(setParoleBoardReportFieldValue).toHaveBeenCalledWith(
        report,
        "healthAssessments",
        "physicalHealth",
        "Managed hypertension.",
      );
    });
  });

  it("saves the tag the PHI picks to the case note's row, with its label and a copy of the note", async () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    // The list shows the newest note first.
    const [newest] = identifiedCaseNotes(CASE.caseNotes).sort((a, b) =>
      b.date.localeCompare(a.date),
    );
    const [facilityChip] = await screen.findAllByRole("button", {
      name: "Facility Notes",
    });
    fireEvent.click(facilityChip);

    await waitFor(() =>
      expect(setParoleBoardReportRowValues).toHaveBeenCalledWith(
        { recordId: "us_id_000001", reportId: "new_report" },
        "caseNotes",
        caseNoteReportRow(newest),
        { tag: "FACILITY" },
      ),
    );
  });

  it("saves the status the PHI picks to the program's row, with its label", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    const waitlisted = CASE.docPrograms.find(
      (program) => program.statusRawText === "WAITLISTED",
    );
    if (!waitlisted?.externalId) throw new Error("No waitlisted program");
    const row = (await screen.findByDisplayValue(waitlisted.name)).closest(
      "tr",
    ) as HTMLElement;
    await user.click(
      within(row).getByRole("button", { name: "Status: Waitlisted" }),
    );
    await user.click(within(row).getByRole("menuitem", { name: "Enrolled" }));

    await waitFor(() =>
      expect(setParoleBoardReportRowValues).toHaveBeenCalledWith(
        { recordId: "us_id_000001", reportId: "new_report" },
        "programming",
        {
          id: waitlisted.externalId,
          source: "ATLAS",
          atlasLabel: programLabel(waitlisted),
        },
        { status: "ENROLLED" },
      ),
    );
  });

  it("saves a picked sentencing date to the offense's row, with its label", async () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    const [pickFirst] = await screen.findAllByRole("button", {
      name: /^Sentencing Date: /,
    });
    fireEvent.click(pickFirst);
    // The 15th is in the month the picker opens on, whatever that month is.
    fireEvent.click(screen.getByRole("gridcell", { name: /15th/ }));

    const [first] = CASE.offenseHistory.offenses;
    await waitFor(() =>
      expect(setParoleBoardReportRowValues).toHaveBeenCalledWith(
        { recordId: "us_id_000001", reportId: "new_report" },
        "offenseInformation",
        {
          id: first.id,
          source: "ATLAS",
          atlasLabel: `${first.conviction} §${first.statute}, Case # ${first.docket}`,
        },
        { sentencingDate: expect.stringMatching(/^\d{4}-\d{2}-15$/) },
      ),
    );
  });

  it("saves an offense's description to its row, with its label", async () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    const [firstBox] = await screen.findAllByLabelText("Description");
    fireEvent.focus(firstBox);
    fireEvent.change(firstBox, {
      target: { value: "Showed a store clerk a handgun." },
    });
    fireEvent.blur(firstBox);

    const [first] = CASE.offenseHistory.offenses;
    await waitFor(() =>
      expect(setParoleBoardReportRowValues).toHaveBeenCalledWith(
        { recordId: "us_id_000001", reportId: "new_report" },
        "descriptionOfCrimes",
        {
          id: first.id,
          source: "ATLAS",
          atlasLabel: `${first.conviction} §${first.statute}, Case # ${first.docket}`,
        },
        { description: "Showed a store clerk a handgun." },
      ),
    );
  });

  it("saves a hearing's corrected outcome to its row, with its label", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
            hearingHistory: [
              { ...CASE.hearingHistory[0], externalId: "930101" },
            ],
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    await user.click(
      await screen.findByRole("button", { name: "Edit Hearing" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Edit Hearing" });
    const outcome = within(dialog).getByRole("textbox", { name: "Outcome" });
    await user.clear(outcome);
    await user.type(outcome, "Granted, to release on the tentative date");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(setParoleBoardReportRowValues).toHaveBeenCalledWith(
        { recordId: "us_id_000001", reportId: "new_report" },
        "hearingHistory",
        {
          id: "930101",
          source: "ATLAS",
          atlasLabel: "1/2018, Regular Hearing, Parole granted",
        },
        { outcome: "Granted, to release on the tentative date" },
      ),
    );
  });
});

describe("UsIdParoleCaseProfile for the commissioner report view", () => {
  let setParoleBoardReportFieldValue: ReturnType<typeof vi.fn>;
  let setParoleBoardReportRowValues: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    const reportsForResident = {
      hydrationState: { status: "hydrated" },
      data: undefined,
      hydrate: vi.fn(),
      unsubscribe: vi.fn(),
    };
    setParoleBoardReportFieldValue = vi.fn().mockResolvedValue(undefined);
    setParoleBoardReportRowValues = vi.fn().mockResolvedValue(undefined);
    vi.mocked(StoreProvider.useRootStore).mockReturnValue({
      firestoreStore: {
        buildParoleBoardReportsForResidentSubscription: () =>
          reportsForResident,
        getOrCreateActiveParoleBoardReport: vi
          .fn()
          .mockResolvedValue("new_report"),
        setParoleBoardReportFieldValue,
        setParoleBoardReportRowValues,
      },
      userStore: {
        activeFeatureVariants: { usIdParoleBoardReports: {} },
        canEditParoleBoardReports: false,
      },
    } as unknown as RootStore);
  });

  it("shows no review mode sidebar controls are present for commissioner", async () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{ ...CASE, recordId: "us_id_000001" }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
    await screen.findByRole("button", { name: "Offense Information" });

    expect(
      screen.queryByRole("button", { name: "Continue Editing" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Review Report" }),
    ).not.toBeInTheDocument();
  });
});

describe("UsIdParoleCaseProfile's Signature card", () => {
  const SIGNED_REPORT = {
    stateCode: "US_ID",
    pseudonymizedId: "anon_000001",
    hearing: { hearingDate: "2026-12-01" },
    status: "IN_PROGRESS",
    createdBy: "phi@example.com",
    createdAt: new Date(2026, 10, 30),
    updatedBy: "phi@example.com",
    updatedAt: new Date(2026, 11, 4),
    sections: {},
    signature: {
      name: "John Doe",
      title: "PHI",
      signedBy: "phi@example.com",
      signedAt: Timestamp.fromDate(new Date(2026, 11, 4)),
    },
  };

  let setParoleBoardReportSignature: ReturnType<typeof vi.fn>;

  /** Mocks a PHI whose resident has a report in progress. */
  function mockReport(report: object) {
    const hydrated = (data: object) => ({
      hydrationState: { status: "hydrated" },
      data,
      hydrate: vi.fn(),
      unsubscribe: vi.fn(),
    });
    setParoleBoardReportSignature = vi.fn().mockResolvedValue(undefined);
    vi.mocked(StoreProvider.useRootStore).mockReturnValue({
      firestoreStore: {
        buildParoleBoardReportsForResidentSubscription: () =>
          hydrated({
            stateCode: "US_ID",
            activeReportId: "report_1",
            latestReport: null,
          }),
        buildParoleBoardReportSubscription: () => hydrated(report),
        setParoleBoardReportSignature,
      },
      userStore: {
        activeFeatureVariants: { usIdParoleBoardReports: {} },
        canEditParoleBoardReports: true,
      },
    } as unknown as RootStore);
  }

  /** Renders the profile and opens the review page. */
  async function openReview() {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
    await user.click(
      await screen.findByRole("button", { name: "Review Report" }),
    );
    return user;
  }

  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterAll(() => {
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  });

  it("shows a signed report's signature and the date it was signed", async () => {
    mockReport(SIGNED_REPORT);
    await openReview();

    expect(screen.getByLabelText("Investigator Signature")).toHaveValue(
      "John Doe",
    );
    const dateSigned = screen.getByText("Date signed")
      .parentElement as HTMLElement;
    expect(within(dateSigned).getByText("December 4, 2026")).toBeVisible();
  });

  it("signs with the name and title trimmed", async () => {
    mockReport({ ...SIGNED_REPORT, signature: undefined });
    const user = await openReview();

    await user.type(
      screen.getByLabelText("Investigator Signature"),
      "  John Doe  ",
    );
    await user.click(screen.getByRole("button", { name: "Sign" }));

    expect(setParoleBoardReportSignature).toHaveBeenCalledWith(
      { recordId: "us_id_000001", reportId: "report_1" },
      "John Doe",
      "PHI",
    );
  });

  /** Returns the Signature card. */
  const signatureCard = () =>
    screen.getByText("Signature").parentElement as HTMLElement;

  it("marks an unsigned report's signature Missing and asks for a name", async () => {
    mockReport({ ...SIGNED_REPORT, signature: undefined });
    const user = await openReview();

    const card = signatureCard();
    const name = within(card).getByLabelText("Investigator Signature");
    expect(within(card).getByText("Missing")).toBeInTheDocument();
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveAccessibleDescription("Signature required");
    expect(within(card).queryByText("Title required")).not.toBeInTheDocument();

    // Typing a name clears the box's error, but the report stays unsigned
    // until the PHI signs.
    await user.type(name, "John Doe");

    expect(
      within(card).queryByText("Signature required"),
    ).not.toBeInTheDocument();
    expect(name).not.toHaveAttribute("aria-invalid");
    expect(within(card).getByText("Missing")).toBeInTheDocument();
  });

  it("asks for a title the PHI clears", async () => {
    mockReport({ ...SIGNED_REPORT, signature: undefined });
    const user = await openReview();

    await user.clear(within(signatureCard()).getByLabelText("Title"));

    expect(
      within(signatureCard()).getByLabelText("Title"),
    ).toHaveAccessibleDescription("Title required");
  });

  it("marks nothing missing on a signed report's card", async () => {
    mockReport(SIGNED_REPORT);
    await openReview();

    const card = signatureCard();
    expect(within(card).queryByText("Missing")).not.toBeInTheDocument();
    expect(
      within(card).queryByText("Signature required"),
    ).not.toBeInTheDocument();
  });

  it("shows an error when signing fails, and lets the PHI try again", async () => {
    mockReport({ ...SIGNED_REPORT, signature: undefined });
    setParoleBoardReportSignature.mockRejectedValue(
      new Error("permission denied"),
    );
    const user = await openReview();

    await user.type(screen.getByLabelText("Investigator Signature"), "John");
    await user.click(screen.getByRole("button", { name: "Sign" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      AUTOSAVE_FAILED_MESSAGE,
    );
    expect(screen.getByRole("button", { name: "Sign" })).toBeEnabled();
  });
});

/**
 * Mocks the root store for a PHI with the report's feature variant on, whose
 * resident's parent report document is reportsForResident and whose report
 * in progress, if any, is activeReport. writers adds FirestoreStore methods a
 * test checks, such as publishParoleBoardReport.
 */
function mockPhiReports(
  reportsForResident: object,
  activeReport?: ParoleBoardReport,
  writers: object = {},
) {
  const hydrated = (data: object | undefined) => ({
    hydrationState: { status: "hydrated" },
    data,
    hydrate: vi.fn(),
    unsubscribe: vi.fn(),
  });
  vi.mocked(StoreProvider.useRootStore).mockReturnValue({
    firestoreStore: {
      buildParoleBoardReportsForResidentSubscription: () =>
        hydrated(reportsForResident),
      buildParoleBoardReportSubscription: () => hydrated(activeReport),
      // The report's hearing has no type, so opening the profile syncs it.
      updateParoleBoardReportHearing: vi.fn().mockResolvedValue(undefined),
      ...writers,
    },
    userStore: {
      activeFeatureVariants: { usIdParoleBoardReports: {} },
      canEditParoleBoardReports: true,
    },
  } as unknown as RootStore);
}

describe("UsIdParoleCaseProfile with a complete, signed report", () => {
  const IN_PROGRESS = {
    stateCode: "US_ID",
    activeReportId: "report_1",
    latestReport: {
      reportId: "report_1",
      status: "IN_PROGRESS",
      hearingDate: "2026-12-01",
    },
  };

  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    mockPhiReports(IN_PROGRESS, completeReport(CASE));
  });

  it("displays the publish report copy once the report is completed", async () => {
    const user = userEvent.setup();
    const publishParoleBoardReport = vi.fn().mockResolvedValue(undefined);
    mockPhiReports(IN_PROGRESS, completeReport(CASE), {
      publishParoleBoardReport,
    });
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    await user.click(
      await screen.findByRole("button", { name: "Review Report" }),
    );

    expect(
      screen.queryByText("Complete all sections to download report."),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        'Clicking "Publish Report" will share this report with Commissioners.',
      ),
    ).toBeInTheDocument();
  });

  it("displays the edited by label for a report that has been updated", async () => {
    const user = userEvent.setup();
    const publishParoleBoardReport = vi.fn().mockResolvedValue(undefined);
    mockPhiReports(IN_PROGRESS, completeReport(CASE), {
      publishParoleBoardReport,
    });
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    await user.click(
      await screen.findByRole("button", { name: "Review Report" }),
    );

    expect(
      screen.getByText("Last edited by: phi@example.", { exact: false }),
    ).toBeInTheDocument();
  });

  it("publishes the report, with a snapshot of every section, once the PHI confirms", async () => {
    const user = userEvent.setup();
    const publishParoleBoardReport = vi.fn().mockResolvedValue(undefined);
    mockPhiReports(IN_PROGRESS, completeReport(CASE), {
      publishParoleBoardReport,
    });
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    await user.click(
      await screen.findByRole("button", { name: "Review Report" }),
    );
    await user.click(screen.getByRole("button", { name: "Publish Report" }));
    expect(publishParoleBoardReport).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Publish" }));

    await waitFor(() => expect(publishParoleBoardReport).toHaveBeenCalled());
    const [report, hearing, snapshots] = publishParoleBoardReport.mock.calls[0];
    expect(report).toEqual({ recordId: "us_id_000001", reportId: "report_1" });
    expect(hearing).toMatchObject({ hearingDate: "2026-12-01" });
    expect(snapshots.manifest.sectionKeys).toEqual(
      Object.keys(snapshots.sections),
    );
    expect(snapshots.sections.summary.fields.summary.value).toBe(
      "Recommends parole.",
    );
  });

  afterAll(() => {
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  });

  it("names the PHI who signed the report as its author in the sidebar", async () => {
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Report Author")).toBeInTheDocument();
  });

  it("enables Publish Report", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );

    await user.click(
      await screen.findByRole("button", { name: "Review Report" }),
    );

    expect(
      screen.getByRole("button", { name: "Publish Report" }),
    ).toBeEnabled();
    expect(screen.queryByText("Missing")).not.toBeInTheDocument();
  });
});

describe("UsIdParoleCaseProfile with a submitted PHI report", () => {
  const DETAINERS =
    "No active detainers, warrants, or no contact orders on file.";
  const COMMENT = "The prosecutor's office opposes parole at this time.";
  const NOT_IN_REPORT =
    "This section wasn’t part of the report when it was published.";

  const phiEdit = <T,>(value: T) => ({
    value,
    updatedBy: "phi@us_id.gov",
    updatedAt: new Date("2026-11-20T15:00:00Z"),
  });

  const SUBMITTED_SECTIONS: ParoleBoardReport["sections"] = {
    criminalHistory: {
      fields: {
        detainersWarrantsNoContactOrders: phiEdit(DETAINERS),
        prosecutorContact: phiEdit("CONTACTED_WITH_COMMENT"),
        prosecutorComment: phiEdit(COMMENT),
      },
      rows: {
        phi_1700000000000_a1b2c3d4: {
          source: "PHI",
          fields: {
            date: phiEdit("2019-04-02"),
            jurisdictionAndCaseNumber: phiEdit("Ada County, Idaho\nCR19-0077"),
            crime: phiEdit("Burglary"),
            disposition: phiEdit("Probation, 3 years"),
          },
        },
      },
    },
  };

  /**
   * Returns the report's snapshot documents, keyed by id, as publishing
   * writes them, listing only sectionKeys in the manifest if given.
   */
  function snapshotDocuments(sectionKeys?: string[]) {
    const { manifest, sections } = reportSnapshots(
      resolveReportSections(
        usIdReportAtlasData(CASE, US_ID_CONFIG.paroleConfig),
        SUBMITTED_SECTIONS,
      ),
    );
    return {
      ...sections,
      [PAROLE_BOARD_REPORT_SNAPSHOT_MANIFEST_ID]: sectionKeys
        ? { ...manifest, sectionKeys }
        : manifest,
    };
  }

  // A PHI with the report's feature variant on, for a resident whose latest
  // report is submitted for the docket hearing.
  function renderSubmittedReport(documents: Record<string, unknown>) {
    const loaded = (data: unknown) => ({
      hydrationState: { status: "hydrated" },
      data,
      hydrate: vi.fn(),
      unsubscribe: vi.fn(),
    });
    vi.mocked(StoreProvider.useRootStore).mockReturnValue({
      firestoreStore: {
        buildParoleBoardReportsForResidentSubscription: () =>
          loaded({
            stateCode: "US_ID",
            activeReportId: null,
            latestReport: {
              reportId: "report_1",
              status: "SUBMITTED",
              hearingDate: "2026-12-01",
            },
          }),
        buildParoleBoardReportSnapshotsSubscription: () => loaded(documents),
        buildParoleBoardReportSubscription: () =>
          loaded({
            stateCode: "US_ID",
            pseudonymizedId: CASE.pseudonymizedId,
            hearing: { hearingDate: "2026-12-01" },
            status: "SUBMITTED",
            createdBy: "phi@us_id.gov",
            createdAt: new Date("2026-11-20T15:00:00Z"),
            updatedBy: "phi@us_id.gov",
            updatedAt: new Date(2026, 11, 4),
            submittedBy: "phi@us_id.gov",
            submittedAt: new Date(2026, 11, 4),
            sections: SUBMITTED_SECTIONS,
          }),
      },
      userStore: {
        activeFeatureVariants: { usIdParoleBoardReports: {} },
        canEditParoleBoardReports: true,
      },
    } as unknown as RootStore);
    render(
      <MemoryRouter>
        <UsIdParoleCaseProfile
          caseDetail={{
            ...CASE,
            recordId: "us_id_000001",
            hearingDate: "2026-12-01",
          }}
          config={US_ID_CONFIG.paroleConfig}
        />
      </MemoryRouter>,
    );
  }

  function section(id: string): HTMLElement {
    const element = document.getElementById(id);
    if (!element) throw new Error(`No section with id ${id}`);
    return element;
  }

  it("shows Criminal History as the PHI submitted it, read-only", async () => {
    renderSubmittedReport(snapshotDocuments());

    await screen.findByText(DETAINERS);
    const criminalHistory = within(section(PAROLE_SECTION_IDS.criminalHistory));
    expect(
      criminalHistory.getByText(
        "Prosecutor's office was contacted and they provided the following comment",
      ),
    ).toBeInTheDocument();
    expect(criminalHistory.getByText(COMMENT)).toBeInTheDocument();
    expect(criminalHistory.getByText("Burglary")).toBeInTheDocument();
    expect(criminalHistory.queryByRole("textbox")).not.toBeInTheDocument();
    expect(criminalHistory.queryByRole("radio")).not.toBeInTheDocument();
    expect(criminalHistory.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("Institutional Work History")).toBeInTheDocument();
    // A published report can't go back to review.
    expect(
      screen.queryByRole("button", { name: "Review Report" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Continue Editing" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Publish Report" }),
    ).not.toBeInTheDocument();
  });

  it("says when the report was published, above it", async () => {
    renderSubmittedReport(snapshotDocuments());

    expect(
      await screen.findByText(
        "This investigation was published on 12/04/2026 and can no longer be edited.",
      ),
    ).toBeInTheDocument();
  });

  it("says nothing about auto-saving on a published report", async () => {
    renderSubmittedReport(snapshotDocuments());

    await screen.findByText("Report Completed");
    expect(screen.queryByText(/auto-saved/)).not.toBeInTheDocument();
  });

  it("shows the date the report was completed in the sidebar", async () => {
    renderSubmittedReport(snapshotDocuments());

    expect(await screen.findByText("Report Completed")).toBeInTheDocument();
    expect(screen.getByText("Dec 4, 2026")).toBeInTheDocument();
  });

  it("shows a section the report has no snapshot of as not part of it", async () => {
    renderSubmittedReport(snapshotDocuments(["criminalHistory"]));

    await screen.findByText(DETAINERS);
    expect(
      within(section(PAROLE_SECTION_IDS.summary)).getByText(NOT_IN_REPORT),
    ).toBeInTheDocument();
    expect(
      within(section(PAROLE_SECTION_IDS.pastActions)).getByText(NOT_IN_REPORT),
    ).toBeInTheDocument();
    // Institutional History is one of today's cards, so without its
    // snapshots it shows today's read-only view and no report boxes.
    expect(
      screen.queryByText("Institutional Work History"),
    ).not.toBeInTheDocument();
  });

  it("shows today's sections under a banner when the report has no snapshots", async () => {
    renderSubmittedReport({});

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn’t load the PHI report",
    );
    expect(screen.queryByText(DETAINERS)).not.toBeInTheDocument();
  });
});
