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

import { captureException } from "@sentry/react";
import { Timestamp } from "firebase/firestore";
import { autorun, runInAction } from "mobx";

import {
  PAROLE_BOARD_REPORT_SNAPSHOT_MANIFEST_ID,
  PAROLE_UNKNOWN_TEXT,
  ParoleBoardReport,
  ParoleBoardReportsForResident,
  ParoleCase,
  paroleCasesFixtureByState,
} from "~datatypes";

import type FirestoreStore from "../../../FirestoreStore";
import type { ParoleBoardReportRef } from "../../../FirestoreStore";
import type UserStore from "../../../RootStore/UserStore";
import { FirestoreSubscription } from "../../../WorkflowsStore/subscriptions/FirestoreSubscription";
import { completeReport } from "../../report/__fixtures__/completeReport";
import {
  ReportAtlasData,
  resolveReportSections,
} from "../../report/reportSections";
import { reportSnapshots } from "../../report/reportSnapshots";
import {
  ParoleBoardReportPresenter,
  reportRowFor,
} from "../ParoleBoardReportPresenter";

vi.mock("@sentry/react", () => ({ captureException: vi.fn() }));

const RECORD_ID = "us_id_000001";
const HEARING_DATE = "2026-11-11";

const CASE: ParoleCase = {
  ...paroleCasesFixtureByState.US_ID["45821"],
  recordId: RECORD_ID,
  hearingDate: HEARING_DATE,
  hearingType: "Parole Grant Hearing",
};

/**
 * Stands in for a CollectionDocumentSubscription. It keeps the real base
 * class, which starts and stops listening as MobX observes its data, and
 * delivers the document it was given, or its error, a moment after it starts
 * listening, as Firestore does.
 */
class FakeSubscription<Data> extends FirestoreSubscription<Data | undefined> {
  startListener = vi.fn();

  stopListener = vi.fn();

  constructor(
    private document: Data | undefined,
    private error?: Error,
  ) {
    super(undefined);
  }

  protected startSnapshotListener() {
    this.startListener();
    const timer = setTimeout(
      () =>
        runInAction(() => {
          if (this.error) {
            this.hydrationState = { status: "failed", error: this.error };
            return;
          }
          this.data = this.document;
          this.hydrationState = { status: "hydrated" };
        }),
      5,
    );
    return () => {
      clearTimeout(timer);
      this.stopListener();
    };
  }
}

function makeReport(status: ParoleBoardReport["status"]): ParoleBoardReport {
  const editedAt = new Date("2026-11-01T12:00:00Z");
  return {
    stateCode: "US_ID",
    pseudonymizedId: CASE.pseudonymizedId,
    // The docket's hearing, so the report has nothing to sync.
    hearing: { hearingDate: HEARING_DATE, hearingType: "Parole Grant Hearing" },
    status,
    createdBy: "phi@example.com",
    createdAt: editedAt,
    updatedBy: "phi@example.com",
    updatedAt: editedAt,
    sections: {},
  };
}

let reportsForResident: FakeSubscription<ParoleBoardReportsForResident>;
let reportsById: Record<string, FakeSubscription<ParoleBoardReport>>;
let snapshotsById: Record<string, FakeSubscription<Record<string, unknown>>>;
let firestoreStore: {
  buildParoleBoardReportsForResidentSubscription: ReturnType<typeof vi.fn>;
  buildParoleBoardReportSubscription: ReturnType<typeof vi.fn>;
  buildParoleBoardReportSnapshotsSubscription: ReturnType<typeof vi.fn>;
  publishParoleBoardReport: ReturnType<typeof vi.fn>;
  updateParoleBoardReportHearing: ReturnType<typeof vi.fn>;
  getOrCreateActiveParoleBoardReport: ReturnType<typeof vi.fn>;
  deleteParoleBoardReportRow: ReturnType<typeof vi.fn>;
  restoreParoleBoardReportRow: ReturnType<typeof vi.fn>;
  setParoleBoardReportRowRemoved: ReturnType<typeof vi.fn>;
  setParoleBoardReportFieldValue: ReturnType<typeof vi.fn>;
  setParoleBoardReportRowValues: ReturnType<typeof vi.fn>;
  revertParoleBoardReportRowValue: ReturnType<typeof vi.fn>;
};
let userStore: {
  activeFeatureVariants: Record<string, unknown>;
  canEditParoleBoardReports: boolean;
};

/**
 * Sets what the resident's parent document holds when it loads. Undefined
 * means the resident has no document yet.
 */
function givenReportsForResident(
  document: ParoleBoardReportsForResident | undefined,
): void {
  reportsForResident = new FakeSubscription(document);
}

function givenReport(reportId: string, report: ParoleBoardReport): void {
  reportsById[reportId] = new FakeSubscription(report);
}

// The Atlas data the presenter resolves sections from. The STG affiliation
// and level of care are set here rather than read from CASE, so the tests can
// check that the resolved sections carry them.
const REPORT_ATLAS: ReportAtlasData = {
  offenses: CASE.offenseHistory.offenses,
  programs: CASE.docPrograms,
  disciplinaryReports: CASE.conductHistory,
  caseNotes: CASE.caseNotes,
  hasTaggableCaseNotes: true,
  securityThreatGroup: "Example Group",
  healthAssessments: {
    mentalHealthLevelOfCare: "3/M — High",
    assessments: [],
  },
  hearingHistory: CASE.hearingHistory ?? [],
};

/**
 * Returns a submitted report's snapshot documents, keyed by id, as publishing
 * writes them: every section resolved from the Atlas data and the report's
 * sections.
 *
 * @param sections - The submitted report's sections.
 * @param atlas - The Atlas data when the PHI submitted the report.
 */
function snapshotDocuments(
  sections: ParoleBoardReport["sections"],
  atlas: ReportAtlasData = REPORT_ATLAS,
): Record<string, unknown> {
  const snapshots = reportSnapshots(resolveReportSections(atlas, sections));
  return {
    [PAROLE_BOARD_REPORT_SNAPSHOT_MANIFEST_ID]: snapshots.manifest,
    ...snapshots.sections,
  };
}

/** Sets what a submitted report's snapshot documents hold when they load. */
function givenSnapshots(
  reportId: string,
  documents: Record<string, unknown>,
): void {
  snapshotsById[reportId] = new FakeSubscription(documents);
}

const SUMMARY_TEXT = "Cooperative throughout the interview.";

const SUBMITTED_SECTIONS: ParoleBoardReport["sections"] = {
  summary: {
    fields: {
      summary: {
        value: SUMMARY_TEXT,
        updatedBy: "phi@example.com",
        updatedAt: new Date("2026-11-02T12:00:00Z"),
      },
    },
  },
};

// The Atlas data when the PHI submitted the report, which has since changed,
// so a test can tell the snapshot's values from today's.
const ATLAS_AT_SUBMISSION: ReportAtlasData = {
  ...REPORT_ATLAS,
  securityThreatGroup: "Earlier Group",
};

function makePresenter(caseDetail: ParoleCase = CASE) {
  return new ParoleBoardReportPresenter(
    firestoreStore as unknown as FirestoreStore,
    userStore as unknown as UserStore,
    caseDetail,
    REPORT_ATLAS,
  );
}

beforeEach(() => {
  givenReportsForResident(undefined);
  reportsById = {};
  snapshotsById = {};
  firestoreStore = {
    buildParoleBoardReportsForResidentSubscription: vi.fn(
      () => reportsForResident,
    ),
    buildParoleBoardReportSubscription: vi.fn(
      ({ reportId }: ParoleBoardReportRef) => reportsById[reportId],
    ),
    // A submitted report a test gives no snapshots has snapshots of every
    // section with no PHI input.
    buildParoleBoardReportSnapshotsSubscription: vi.fn(
      ({ reportId }: ParoleBoardReportRef) =>
        snapshotsById[reportId] ?? new FakeSubscription(snapshotDocuments({})),
    ),
    publishParoleBoardReport: vi.fn().mockResolvedValue(undefined),
    updateParoleBoardReportHearing: vi.fn().mockResolvedValue(undefined),
    getOrCreateActiveParoleBoardReport: vi.fn().mockResolvedValue("new_report"),
    deleteParoleBoardReportRow: vi.fn().mockResolvedValue(undefined),
    restoreParoleBoardReportRow: vi.fn().mockResolvedValue(undefined),
    setParoleBoardReportRowRemoved: vi.fn().mockResolvedValue(undefined),
    setParoleBoardReportFieldValue: vi.fn().mockResolvedValue(undefined),
    setParoleBoardReportRowValues: vi.fn().mockResolvedValue(undefined),
    revertParoleBoardReportRowValue: vi.fn().mockResolvedValue(undefined),
  };
  // A PHI with the report's feature variant on.
  userStore = {
    activeFeatureVariants: { usIdParoleBoardReports: {} },
    canEditParoleBoardReports: true,
  };
});

describe("who reads reports", () => {
  test("nothing reads reports with the feature variant off", async () => {
    userStore.activeFeatureVariants = {};
    const presenter = makePresenter();

    expect(presenter.hydrationState).toEqual({ status: "hydrated" });
    await presenter.hydrate();

    expect(reportsForResident.startListener).not.toHaveBeenCalled();
    expect(presenter.mode).toBeUndefined();
  });

  test("nothing reads reports for a commissioner", async () => {
    userStore.canEditParoleBoardReports = false;
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(reportsForResident.startListener).not.toHaveBeenCalled();
    expect(
      firestoreStore.buildParoleBoardReportSubscription,
    ).not.toHaveBeenCalled();
    expect(presenter.mode).toBeUndefined();
  });

  test("nothing reads reports for a case with no record id", async () => {
    const presenter = makePresenter({ ...CASE, recordId: undefined });

    await presenter.hydrate();

    expect(
      firestoreStore.buildParoleBoardReportsForResidentSubscription,
    ).not.toHaveBeenCalled();
    expect(presenter.hydrationState).toEqual({ status: "hydrated" });
    expect(presenter.mode).toBeUndefined();
  });
});

describe("loading", () => {
  test("loads the parent document, then the report in progress", async () => {
    const report = makeReport("IN_PROGRESS");
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    givenReport("report_1", report);
    const presenter = makePresenter();

    expect(presenter.hydrationState).toEqual({ status: "needs hydration" });
    await presenter.hydrate();

    expect(presenter.hydrationState).toEqual({ status: "hydrated" });
    expect(presenter.reportFailedToLoad).toBe(false);
    expect(
      firestoreStore.buildParoleBoardReportsForResidentSubscription,
    ).toHaveBeenCalledWith(RECORD_ID);
    expect(
      firestoreStore.buildParoleBoardReportSubscription,
    ).toHaveBeenCalledWith({ recordId: RECORD_ID, reportId: "report_1" });
    expect(presenter.report).toEqual(report);
  });

  test("keeps listening while it loads for a page watching it", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    givenReport("report_1", makeReport("IN_PROGRESS"));
    const presenter = makePresenter();
    const stopWatching = autorun(() => presenter.hydrationState);

    await presenter.hydrate();

    expect(presenter.hydrationState).toEqual({ status: "hydrated" });
    expect(reportsForResident.stopListener).not.toHaveBeenCalled();
    expect(reportsById.report_1.stopListener).not.toHaveBeenCalled();
    stopWatching();
  });

  test("fails when the report fails to load", async () => {
    const error = new Error("permission denied");
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    reportsById.report_1 = new FakeSubscription<ParoleBoardReport>(
      undefined,
      error,
    );
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.hydrationState).toEqual({ status: "failed", error });
    expect(presenter.reportFailedToLoad).toBe(true);
  });

  test("stops listening once the page stops watching it", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    givenReport("report_1", makeReport("IN_PROGRESS"));
    const presenter = makePresenter();
    const stopWatching = autorun(() => presenter.hydrationState);
    await presenter.hydrate();

    stopWatching();

    expect(reportsForResident.stopListener).toHaveBeenCalled();
    expect(reportsById.report_1.stopListener).toHaveBeenCalled();
  });
});

describe("mode", () => {
  test("shows today's profile when the reports fail to load", async () => {
    reportsForResident = new FakeSubscription<ParoleBoardReportsForResident>(
      undefined,
      new Error("permission denied"),
    );
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.mode).toBeUndefined();
    expect(presenter.report).toBeUndefined();
  });

  test("edits a report in progress", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: {
        reportId: "report_1",
        status: "IN_PROGRESS",
        hearingDate: HEARING_DATE,
      },
    });
    givenReport("report_1", makeReport("IN_PROGRESS"));
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.mode).toBe("EDIT");
  });

  test("edits an empty report when the resident has none yet", async () => {
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.mode).toBe("EDIT");
    expect(presenter.report).toBeUndefined();
  });

  test("shows a submitted report for the docket hearing read-only", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: null,
      latestReport: {
        reportId: "report_1",
        status: "SUBMITTED",
        hearingDate: HEARING_DATE,
      },
    });
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.mode).toBe("READ");
    expect(presenter.report).toBeUndefined();
  });

  test("shows the report read-only once it's submitted, before its parent document catches up", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    givenReport("report_1", makeReport("SUBMITTED"));
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.mode).toBe("READ");
  });

  test("starts a new report when the docket shows a later hearing than the submitted one", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: null,
      latestReport: {
        reportId: "report_1",
        status: "SUBMITTED",
        hearingDate: "2025-10-01",
      },
    });
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.mode).toBe("EDIT");
  });

  test("shows the last submitted report read-only when the resident has no docket hearing", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: null,
      latestReport: {
        reportId: "report_1",
        status: "SUBMITTED",
        hearingDate: "2025-10-01",
      },
    });
    const presenter = makePresenter({ ...CASE, hearingDate: undefined });

    await presenter.hydrate();

    expect(presenter.mode).toBe("READ");
  });

  test("shows no report when the resident has none and no docket hearing", async () => {
    const presenter = makePresenter({ ...CASE, hearingDate: undefined });

    await presenter.hydrate();

    expect(presenter.mode).toBeUndefined();
  });
});

describe("sections", () => {
  test("resolves each section from the Atlas data and the report in progress", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: {
        reportId: "report_1",
        status: "IN_PROGRESS",
        hearingDate: HEARING_DATE,
      },
    });
    givenReport("report_1", {
      ...makeReport("IN_PROGRESS"),
      sections: {
        summary: {
          fields: {
            summary: {
              value: "Resident has completed every recommended program.",
              updatedBy: "phi@example.com",
              updatedAt: new Date("2026-11-02T12:00:00Z"),
            },
          },
        },
      },
    });
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.sections?.summary?.fields.summary).toMatchObject({
      value: "Resident has completed every recommended program.",
      source: "PHI",
    });
    expect(
      presenter.sections?.securityThreatGroup?.fields.affiliations,
    ).toMatchObject({ value: "Example Group", source: "ATLAS" });
    expect(
      presenter.sections?.healthAssessments?.fields.mentalHealthLevelOfCare,
    ).toMatchObject({ value: "3/M — High", source: "ATLAS" });
  });

  test("resolves Atlas data alone before the PHI's first edit creates the report", async () => {
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.sections?.summary?.fields.summary).toMatchObject({
      value: null,
      source: "ATLAS",
    });
    expect(
      presenter.sections?.securityThreatGroup?.fields.affiliations.value,
    ).toBe("Example Group");
  });

  test("is undefined when the profile shows no report", async () => {
    const presenter = makePresenter({ ...CASE, hearingDate: undefined });

    await presenter.hydrate();

    expect(presenter.sections).toBeUndefined();
  });
});

describe("sections of a submitted report", () => {
  const SUBMITTED_FOR_HEARING: ParoleBoardReportsForResident = {
    stateCode: "US_ID",
    activeReportId: null,
    latestReport: {
      reportId: "report_1",
      status: "SUBMITTED",
      hearingDate: HEARING_DATE,
    },
  };

  test("shows the sections from the report's snapshots, with the Atlas data as it was", async () => {
    givenReportsForResident(SUBMITTED_FOR_HEARING);
    givenSnapshots(
      "report_1",
      snapshotDocuments(SUBMITTED_SECTIONS, ATLAS_AT_SUBMISSION),
    );
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(
      firestoreStore.buildParoleBoardReportSnapshotsSubscription,
    ).toHaveBeenCalledWith({ recordId: RECORD_ID, reportId: "report_1" });
    expect(presenter.mode).toBe("READ");
    expect(presenter.sections?.summary?.fields.summary).toMatchObject({
      value: SUMMARY_TEXT,
      source: "PHI",
    });
    expect(
      presenter.sections?.securityThreatGroup?.fields.affiliations.value,
    ).toBe("Earlier Group");
  });

  test("shows the report's snapshots once it's submitted, before its parent document catches up", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    givenReport("report_1", makeReport("SUBMITTED"));
    givenSnapshots("report_1", snapshotDocuments(SUBMITTED_SECTIONS));
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.sections?.summary?.fields.summary.value).toBe(
      SUMMARY_TEXT,
    );
  });

  test("says when the PHI published the report, from its document", async () => {
    givenReportsForResident(SUBMITTED_FOR_HEARING);
    givenReport("report_1", {
      ...makeReport("SUBMITTED"),
      submittedAt: Timestamp.fromDate(new Date(2026, 11, 4)),
    });
    givenSnapshots("report_1", snapshotDocuments(SUBMITTED_SECTIONS));
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.mode).toBe("READ");
    expect(presenter.publishedAt).toEqual(new Date(2026, 11, 4));
  });

  test("still shows a submitted report whose document fails to load, with no published date", async () => {
    givenReportsForResident(SUBMITTED_FOR_HEARING);
    const error = new Error("permission denied");
    reportsById.report_1 = new FakeSubscription<ParoleBoardReport>(
      undefined,
      error,
    );
    givenSnapshots("report_1", snapshotDocuments(SUBMITTED_SECTIONS));
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.reportFailedToLoad).toBe(false);
    expect(presenter.sections?.summary?.fields.summary.value).toBe(
      SUMMARY_TEXT,
    );
    expect(presenter.publishedAt).toBeUndefined();
    expect(vi.mocked(captureException)).toHaveBeenCalledWith(error);
  });

  test("names the PHI who signed a published report as its author", async () => {
    givenReportsForResident(SUBMITTED_FOR_HEARING);
    givenReport("report_1", {
      ...makeReport("SUBMITTED"),
      signature: {
        name: "John Doe",
        title: "PHI",
        signedBy: "phi@example.com",
        signedAt: new Date(2026, 11, 4),
      },
    });
    givenSnapshots("report_1", snapshotDocuments(SUBMITTED_SECTIONS));
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.reportAuthor).toBe("John Doe");
  });

  test("names the PHI who signed a report in progress as its author", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    givenReport("report_1", {
      ...makeReport("IN_PROGRESS"),
      signature: {
        name: "John Doe",
        title: "PHI",
        signedBy: "phi@example.com",
        signedAt: new Date(2026, 11, 4),
      },
    });
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.mode).toBe("EDIT");
    expect(presenter.reportAuthor).toBe("John Doe");
  });

  test("names no author before the PHI signs", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    givenReport("report_1", makeReport("IN_PROGRESS"));
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.reportAuthor).toBeUndefined();
  });

  test("has no published date for a report in progress", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    givenReport("report_1", {
      ...makeReport("IN_PROGRESS"),
      submittedAt: new Date(2026, 11, 4),
    });
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.mode).toBe("EDIT");
    expect(presenter.publishedAt).toBeUndefined();
  });

  test("leaves out a section the report has no snapshot of", async () => {
    givenReportsForResident(SUBMITTED_FOR_HEARING);
    givenSnapshots("report_1", {
      ...snapshotDocuments(SUBMITTED_SECTIONS),
      [PAROLE_BOARD_REPORT_SNAPSHOT_MANIFEST_ID]: {
        schemaVersion: 1,
        sectionKeys: ["summary"],
      },
    });
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(Object.keys(presenter.sections ?? {})).toEqual(["summary"]);
  });

  test("shows today's profile under the banner when the report has no snapshots", async () => {
    givenReportsForResident(SUBMITTED_FOR_HEARING);
    givenSnapshots("report_1", {});
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.reportFailedToLoad).toBe(true);
    expect(presenter.mode).toBeUndefined();
    expect(presenter.sections).toBeUndefined();
  });

  test("shows today's profile under the banner when the snapshots fail to load", async () => {
    givenReportsForResident(SUBMITTED_FOR_HEARING);
    snapshotsById.report_1 = new FakeSubscription<Record<string, unknown>>(
      undefined,
      new Error("permission denied"),
    );
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.reportFailedToLoad).toBe(true);
    expect(presenter.mode).toBeUndefined();
  });

  test("reads the snapshots once the report in progress is submitted", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: {
        reportId: "report_1",
        status: "IN_PROGRESS",
        hearingDate: HEARING_DATE,
      },
    });
    givenReport("report_1", makeReport("IN_PROGRESS"));
    givenSnapshots("report_1", snapshotDocuments(SUBMITTED_SECTIONS));
    const presenter = makePresenter();
    await presenter.hydrate();
    // A page watching the sections, as the profile does.
    const stopWatching = autorun(() => presenter.sections);
    expect(presenter.mode).toBe("EDIT");

    runInAction(() => {
      reportsById.report_1.data = makeReport("SUBMITTED");
    });

    await vi.waitFor(() =>
      expect(presenter.sections?.summary?.fields.summary.value).toBe(
        SUMMARY_TEXT,
      ),
    );
    expect(presenter.mode).toBe("READ");
    stopWatching();
  });
});

describe("publish", () => {
  const IN_PROGRESS_FOR_HEARING: ParoleBoardReportsForResident = {
    stateCode: "US_ID",
    activeReportId: "report_1",
    latestReport: {
      reportId: "report_1",
      status: "IN_PROGRESS",
      hearingDate: HEARING_DATE,
    },
  };

  // A signed report with every required field filled in, for the docket's
  // hearing, so it has nothing to sync.
  const COMPLETE_REPORT = completeReport(CASE, {
    hearing: { hearingDate: HEARING_DATE, hearingType: "Parole Grant Hearing" },
  });

  test("publishes the report in progress, with a snapshot of every section, for the docket hearing", async () => {
    givenReportsForResident(IN_PROGRESS_FOR_HEARING);
    givenReport("report_1", COMPLETE_REPORT);
    const presenter = makePresenter();
    await presenter.hydrate();

    expect(presenter.missingRequiredFields).toEqual([]);
    expect(presenter.canPublish).toBe(true);
    await presenter.publish();

    expect(firestoreStore.publishParoleBoardReport).toHaveBeenCalledWith(
      { recordId: RECORD_ID, reportId: "report_1" },
      { hearingDate: HEARING_DATE, hearingType: "Parole Grant Hearing" },
      reportSnapshots(
        resolveReportSections(REPORT_ATLAS, COMPLETE_REPORT.sections),
      ),
    );
    const [, , snapshots] =
      firestoreStore.publishParoleBoardReport.mock.calls[0];
    expect(snapshots.sections.summary.fields.summary.value).toBe(
      "Recommends parole.",
    );
  });

  test("can't publish a report that's unsigned or missing a required field", async () => {
    givenReportsForResident(IN_PROGRESS_FOR_HEARING);
    givenReport("report_1", { ...COMPLETE_REPORT, signature: undefined });
    const presenter = makePresenter();
    await presenter.hydrate();

    expect(presenter.missingRequiredFields).toEqual([
      { section: "signature", field: "name" },
      { section: "signature", field: "title" },
    ]);
    expect(presenter.canPublish).toBe(false);
    await expect(presenter.publish()).rejects.toThrow(
      "Trying to publish a PHI report that isn't ready",
    );
    expect(firestoreStore.publishParoleBoardReport).not.toHaveBeenCalled();
  });

  test("keeps the report's own hearing when the docket shows none", async () => {
    givenReportsForResident(IN_PROGRESS_FOR_HEARING);
    givenReport("report_1", COMPLETE_REPORT);
    const presenter = makePresenter({ ...CASE, hearingDate: undefined });
    await presenter.hydrate();

    await presenter.publish();

    expect(firestoreStore.publishParoleBoardReport).toHaveBeenCalledWith(
      { recordId: RECORD_ID, reportId: "report_1" },
      { hearingDate: HEARING_DATE, hearingType: "Parole Grant Hearing" },
      expect.anything(),
    );
  });

  test("can't publish before the PHI's first edit creates the report", async () => {
    const presenter = makePresenter();
    await presenter.hydrate();

    expect(presenter.mode).toBe("EDIT");
    expect(presenter.canPublish).toBe(false);
    await expect(presenter.publish()).rejects.toThrow(
      "Trying to publish a PHI report that isn't ready",
    );
    expect(firestoreStore.publishParoleBoardReport).not.toHaveBeenCalled();
  });

  test("can't publish a report that's already submitted", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: null,
      latestReport: {
        reportId: "report_1",
        status: "SUBMITTED",
        hearingDate: HEARING_DATE,
      },
    });
    const presenter = makePresenter();
    await presenter.hydrate();

    expect(presenter.canPublish).toBe(false);
    expect(presenter.missingRequiredFields).toEqual([]);
    await expect(presenter.publish()).rejects.toThrow();
    expect(firestoreStore.publishParoleBoardReport).not.toHaveBeenCalled();
  });
});

describe("hearing sync", () => {
  const IN_PROGRESS: ParoleBoardReportsForResident = {
    stateCode: "US_ID",
    activeReportId: "report_1",
    latestReport: {
      reportId: "report_1",
      status: "IN_PROGRESS",
      hearingDate: "2026-10-01",
    },
  };

  // A report created for a hearing due date that the docket has since
  // replaced with a scheduled date.
  const OLD_HEARING_REPORT: ParoleBoardReport = {
    ...makeReport("IN_PROGRESS"),
    hearing: { hearingDate: "2026-10-01" },
  };

  test("moves the report in progress to the docket's hearing when the docket has moved it", async () => {
    givenReportsForResident(IN_PROGRESS);
    givenReport("report_1", OLD_HEARING_REPORT);
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(firestoreStore.updateParoleBoardReportHearing).toHaveBeenCalledWith(
      { recordId: RECORD_ID, reportId: "report_1" },
      { hearingDate: HEARING_DATE, hearingType: "Parole Grant Hearing" },
    );
  });

  test("writes nothing when the report's hearing matches the docket's", async () => {
    givenReportsForResident(IN_PROGRESS);
    givenReport("report_1", makeReport("IN_PROGRESS"));
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(
      firestoreStore.updateParoleBoardReportHearing,
    ).not.toHaveBeenCalled();
  });

  test("writes nothing for a report that's already submitted", async () => {
    givenReportsForResident({ ...IN_PROGRESS, latestReport: null });
    givenReport("report_1", { ...OLD_HEARING_REPORT, status: "SUBMITTED" });
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.mode).toBe("READ");
    expect(
      firestoreStore.updateParoleBoardReportHearing,
    ).not.toHaveBeenCalled();
  });

  test("writes nothing when the docket shows no hearing", async () => {
    givenReportsForResident(IN_PROGRESS);
    givenReport("report_1", OLD_HEARING_REPORT);
    const presenter = makePresenter({ ...CASE, hearingDate: undefined });

    await presenter.hydrate();

    expect(presenter.mode).toBe("EDIT");
    expect(
      firestoreStore.updateParoleBoardReportHearing,
    ).not.toHaveBeenCalled();
  });

  test("still loads the profile when moving the hearing fails, and reports the failure", async () => {
    givenReportsForResident(IN_PROGRESS);
    givenReport("report_1", OLD_HEARING_REPORT);
    const error = new Error("permission denied");
    firestoreStore.updateParoleBoardReportHearing.mockRejectedValue(error);
    const presenter = makePresenter();

    await presenter.hydrate();

    expect(presenter.hydrationState).toEqual({ status: "hydrated" });
    expect(presenter.mode).toBe("EDIT");
    await vi.waitFor(() =>
      expect(vi.mocked(captureException)).toHaveBeenCalledWith(error),
    );
  });
});

describe("editReport", () => {
  test("the first edit creates the report for the docket hearing", async () => {
    const presenter = makePresenter();
    await presenter.hydrate();
    const write = vi.fn().mockResolvedValue(undefined);

    await presenter.editReport(write);

    expect(
      firestoreStore.getOrCreateActiveParoleBoardReport,
    ).toHaveBeenCalledWith(RECORD_ID, CASE.pseudonymizedId, {
      hearingDate: HEARING_DATE,
      hearingType: "Parole Grant Hearing",
    });
    expect(write).toHaveBeenCalledWith({
      recordId: RECORD_ID,
      reportId: "new_report",
    });
  });

  test("leaves the hearing type out when the profile has none", async () => {
    const presenter = makePresenter({
      ...CASE,
      hearingType: PAROLE_UNKNOWN_TEXT,
    });
    await presenter.hydrate();

    await presenter.editReport(vi.fn().mockResolvedValue(undefined));

    expect(
      firestoreStore.getOrCreateActiveParoleBoardReport,
    ).toHaveBeenCalledWith(RECORD_ID, CASE.pseudonymizedId, {
      hearingDate: HEARING_DATE,
    });
  });

  test("later edits write to the report in progress", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    givenReport("report_1", makeReport("IN_PROGRESS"));
    const presenter = makePresenter();
    await presenter.hydrate();
    const write = vi.fn().mockResolvedValue(undefined);

    await presenter.editReport(write);

    expect(
      firestoreStore.getOrCreateActiveParoleBoardReport,
    ).not.toHaveBeenCalled();
    expect(write).toHaveBeenCalledWith({
      recordId: RECORD_ID,
      reportId: "report_1",
    });
  });

  test("writes nothing when FirestoreStore skips creating the report", async () => {
    firestoreStore.getOrCreateActiveParoleBoardReport.mockResolvedValue(
      undefined,
    );
    const presenter = makePresenter();
    await presenter.hydrate();
    const write = vi.fn();

    await presenter.editReport(write);

    expect(write).not.toHaveBeenCalled();
  });

  test("refuses to edit a submitted report", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: null,
      latestReport: {
        reportId: "report_1",
        status: "SUBMITTED",
        hearingDate: HEARING_DATE,
      },
    });
    const presenter = makePresenter();
    await presenter.hydrate();
    const write = vi.fn();

    await expect(presenter.editReport(write)).rejects.toThrow(
      "Trying to edit a PHI report the profile shows read-only",
    );
    expect(
      firestoreStore.getOrCreateActiveParoleBoardReport,
    ).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  test("refuses to edit a report that failed to load", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    reportsById.report_1 = new FakeSubscription<ParoleBoardReport>(
      undefined,
      new Error("permission denied"),
    );
    const presenter = makePresenter();
    await presenter.hydrate();
    const write = vi.fn();

    await expect(presenter.editReport(write)).rejects.toThrow(
      "Trying to edit a PHI report the profile shows read-only",
    );
    expect(write).not.toHaveBeenCalled();
  });

  test("setFieldValue saves a section field, creating the report on the first edit", async () => {
    const presenter = makePresenter();
    await presenter.hydrate();

    await presenter.setFieldValue("summary", "fourthAmendmentWaiver", "YES");

    expect(
      firestoreStore.getOrCreateActiveParoleBoardReport,
    ).toHaveBeenCalled();
    expect(firestoreStore.setParoleBoardReportFieldValue).toHaveBeenCalledWith(
      { recordId: RECORD_ID, reportId: "new_report" },
      "summary",
      "fourthAmendmentWaiver",
      "YES",
    );
  });

  test("setRowValues saves a row's values in one write, creating the report on the first edit", async () => {
    const presenter = makePresenter();
    await presenter.hydrate();
    const row = { id: "phi_1793800000000_a1b2c3d4", source: "PHI" as const };

    await presenter.setRowValues("personalHistory", row, {
      substance: "Alcohol",
      ageOfFirstUse: 16,
    });

    expect(
      firestoreStore.getOrCreateActiveParoleBoardReport,
    ).toHaveBeenCalled();
    expect(firestoreStore.setParoleBoardReportRowValues).toHaveBeenCalledWith(
      { recordId: RECORD_ID, reportId: "new_report" },
      "personalHistory",
      row,
      { substance: "Alcohol", ageOfFirstUse: 16 },
    );
  });

  test("revertRowValue deletes the PHI's value so the row shows Atlas's again", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    givenReport("report_1", makeReport("IN_PROGRESS"));
    const presenter = makePresenter();
    await presenter.hydrate();

    await presenter.revertRowValue(
      "offenseInformation",
      "1001",
      "sentencingDate",
    );

    expect(firestoreStore.revertParoleBoardReportRowValue).toHaveBeenCalledWith(
      { recordId: RECORD_ID, reportId: "report_1" },
      "offenseInformation",
      "1001",
      "sentencingDate",
    );
  });

  test("revertRowValue reverts several fields in one write", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    givenReport("report_1", makeReport("IN_PROGRESS"));
    const presenter = makePresenter();
    await presenter.hydrate();

    await presenter.revertRowValue("programming", "900204", "date", "status");

    expect(
      firestoreStore.revertParoleBoardReportRowValue,
    ).toHaveBeenCalledTimes(1);
    expect(firestoreStore.revertParoleBoardReportRowValue).toHaveBeenCalledWith(
      { recordId: RECORD_ID, reportId: "report_1" },
      "programming",
      "900204",
      "date",
      "status",
    );
  });

  test("revertRowValue refuses a report the profile shows read-only", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: null,
      latestReport: {
        reportId: "report_1",
        status: "SUBMITTED",
        hearingDate: HEARING_DATE,
      },
    });
    const presenter = makePresenter();
    await presenter.hydrate();

    await expect(
      presenter.revertRowValue("offenseInformation", "1001", "sentencingDate"),
    ).rejects.toThrow(
      "Trying to edit a PHI report the profile shows read-only",
    );
    expect(
      firestoreStore.revertParoleBoardReportRowValue,
    ).not.toHaveBeenCalled();
  });

  test("refuses to edit for a commissioner", async () => {
    userStore.canEditParoleBoardReports = false;
    const presenter = makePresenter();
    await presenter.hydrate();

    await expect(presenter.editReport(vi.fn())).rejects.toThrow(
      "Trying to edit a PHI report the profile shows read-only",
    );
    expect(
      firestoreStore.getOrCreateActiveParoleBoardReport,
    ).not.toHaveBeenCalled();
  });
});

describe("deleteRow", () => {
  test("deletes a row still in Atlas, such as an untagged case note, rather than marking it removed", async () => {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    givenReport("report_1", makeReport("IN_PROGRESS"));
    const presenter = makePresenter();
    await presenter.hydrate();

    await presenter.deleteRow("caseNotes", "910001");

    expect(firestoreStore.deleteParoleBoardReportRow).toHaveBeenCalledWith(
      { recordId: RECORD_ID, reportId: "report_1" },
      "caseNotes",
      "910001",
    );
    expect(
      firestoreStore.setParoleBoardReportRowRemoved,
    ).not.toHaveBeenCalled();
  });
});

describe("removeRow", () => {
  const REPORT_REF = { recordId: RECORD_ID, reportId: "report_1" };
  const ADDED_ROW_ID = "phi_1793800000000_a1b2c3d4";
  const addedRowEntry = {
    source: "PHI" as const,
    fields: {
      notes: {
        value: "Sentenced, entered custody",
        updatedBy: "phi@example.com",
        updatedAt: new Date("2026-11-01T12:00:00Z"),
      },
    },
  };

  async function presenterWithReport() {
    givenReportsForResident({
      stateCode: "US_ID",
      activeReportId: "report_1",
      latestReport: null,
    });
    givenReport("report_1", {
      ...makeReport("IN_PROGRESS"),
      sections: { pastActions: { rows: { [ADDED_ROW_ID]: addedRowEntry } } },
    });
    const presenter = makePresenter();
    await presenter.hydrate();
    return presenter;
  }

  test("deletes a row the PHI added right away, and undo writes it back as it was", async () => {
    const presenter = await presenterWithReport();

    const { done, undo } = presenter.removeRow("pastActions", {
      id: ADDED_ROW_ID,
      status: "ADDED_BY_PHI",
      label: null,
    });
    await done;

    expect(firestoreStore.deleteParoleBoardReportRow).toHaveBeenCalledWith(
      REPORT_REF,
      "pastActions",
      ADDED_ROW_ID,
    );
    expect(firestoreStore.restoreParoleBoardReportRow).not.toHaveBeenCalled();

    await undo();

    expect(firestoreStore.restoreParoleBoardReportRow).toHaveBeenCalledWith(
      REPORT_REF,
      "pastActions",
      ADDED_ROW_ID,
      addedRowEntry,
    );
  });

  test("marks a row still in Atlas as removed, and undo clears the mark", async () => {
    const presenter = await presenterWithReport();
    const atlasRow = { id: "1001", source: "ATLAS", atlasLabel: "Robbery" };

    const { done, undo } = presenter.removeRow("offenseInformation", {
      id: "1001",
      status: "IN_ATLAS",
      label: "Robbery",
    });
    await done;

    expect(firestoreStore.setParoleBoardReportRowRemoved).toHaveBeenCalledWith(
      REPORT_REF,
      "offenseInformation",
      atlasRow,
      true,
    );
    expect(firestoreStore.deleteParoleBoardReportRow).not.toHaveBeenCalled();

    await undo();

    expect(
      firestoreStore.setParoleBoardReportRowRemoved,
    ).toHaveBeenLastCalledWith(
      REPORT_REF,
      "offenseInformation",
      atlasRow,
      false,
    );
  });

  test("writes nothing for a row that has no input left to remove", async () => {
    const presenter = await presenterWithReport();

    const { done, undo } = presenter.removeRow("pastActions", {
      id: "phi_already_removed",
      status: "ADDED_BY_PHI",
      label: null,
    });
    await done;
    await undo();

    expect(firestoreStore.deleteParoleBoardReportRow).not.toHaveBeenCalled();
    expect(firestoreStore.restoreParoleBoardReportRow).not.toHaveBeenCalled();
  });
});

describe("reportRowFor", () => {
  test("names a row from Atlas by its label, so it keeps a name after leaving Atlas", () => {
    expect(
      reportRowFor({
        id: "1001",
        status: "IN_ATLAS",
        label: "Robbery §18-6501, Case # CR25-08-1142",
      }),
    ).toEqual({
      id: "1001",
      source: "ATLAS",
      atlasLabel: "Robbery §18-6501, Case # CR25-08-1142",
    });
    expect(
      reportRowFor({
        id: "0998",
        status: "NO_LONGER_IN_ATLAS",
        label: "Burglary §18-1401, Case # 2019-CF-0077",
      }),
    ).toEqual({
      id: "0998",
      source: "ATLAS",
      atlasLabel: "Burglary §18-1401, Case # 2019-CF-0077",
    });
  });

  test("gives a row the PHI added no label", () => {
    expect(
      reportRowFor({
        id: "phi_1793800000000_a1b2c3d4",
        status: "ADDED_BY_PHI",
        label: null,
      }),
    ).toEqual({ id: "phi_1793800000000_a1b2c3d4", source: "PHI" });
  });
});
