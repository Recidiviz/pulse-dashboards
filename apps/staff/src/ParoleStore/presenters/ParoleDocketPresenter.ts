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

import { addDays, startOfToday, subDays } from "date-fns";
import { makeAutoObservable, runInAction } from "mobx";

import { ParoleBoardReportsForResident, ParoleHearing } from "~datatypes";
import { Hydratable, HydratesFromSource } from "~hydration-utils";

import {
  FilterField,
  FilterOption,
  FilterType,
  ParoleDocketColumn,
  ParoleDocketRow,
} from "../../core/models/types";
import { FilterPresenter } from "../../FilterStore/FilterPresenter";
import { formatDateToISO } from "../../utils";
import { ParoleFilterStore } from "../ParoleFilterStore";
import { ParoleStore } from "../ParoleStore";
import {
  PAROLE_BOARD_REPORT_DOCKET_STATUS_LABELS,
  reportDocketStatus,
} from "../report/reportStatus";
import { formatDocId } from "../utils";

type ParoleDocketFilterField = "facility" | "hearingType" | "reportStatus";

// The Status filter lists every status, in the order a report moves through
// them, even one no resident has.
const REPORT_STATUS_FILTER_OPTIONS: Array<FilterOption> = Object.entries(
  PAROLE_BOARD_REPORT_DOCKET_STATUS_LABELS,
).map(([value, label]) => ({ value, label }));

/**
 * Drives the Parole docket (upcoming hearings) list page: hydrates the
 * hearings fixture/API data and holds the filter UI state (via a
 * WorkflowsFilterDropdown-compatible FilterPresenter/FilterStoreBase pair).
 * Column sorting itself is delegated to CaseloadTable's built-in client-side
 * sorting. For a user who sees the Status column, it also loads where each
 * resident's parole board report stands, for the column and its filter.
 */
export class ParoleDocketPresenter
  implements Hydratable, FilterPresenter<ParoleFilterStore>
{
  searchQuery = "";

  readonly filterStore: ParoleFilterStore;

  /**
   * The docket residents' parent report documents, keyed by record id,
   * once loaded. A resident with no parent document has no entry. Each visit
   * to the docket builds a new presenter and loads them again, so a report
   * published since the last visit shows as Published.
   */
  private reportsByRecordId?: Map<string, ParoleBoardReportsForResident>;

  constructor(private paroleStore: ParoleStore) {
    this.filterStore = new ParoleFilterStore(() => ({
      facility: this.uniqueValues("facility"),
      hearingType: this.uniqueValues("hearingType"),
      ...(this.readsReportStatuses && {
        reportStatus: REPORT_STATUS_FILTER_OPTIONS,
      }),
    }));

    makeAutoObservable(this);

    this.hydrator = new HydratesFromSource({
      expectPopulated: [
        () => {
          if (this.paroleStore.hearings === undefined)
            throw new Error("Failed to populate Parole hearings");
        },
        () => {
          if (this.readsReportStatuses && this.reportsByRecordId === undefined)
            throw new Error("Failed to populate report statuses");
        },
      ],
      populate: async () => {
        await this.paroleStore.populateHearings();
        if (this.readsReportStatuses) await this.populateReportStatuses();
      },
    });
  }

  private hydrator: HydratesFromSource;

  get hydrationState() {
    return this.hydrator.hydrationState;
  }

  hydrate(): Promise<void> {
    return this.hydrator.hydrate();
  }

  /**
   * The hearings this docket shows: the store's cached set, narrowed to the
   * tenant's `windowDaysBefore`/`windowDaysAfter`. The rows, and everything
   * else on this presenter, derive from here, so the filter options, counts,
   * and rows describe the same hearings.
   */
  private get hearingsInWindow(): Array<ParoleHearing> {
    const hearings = this.paroleStore.hearings ?? [];
    const { windowDaysAfter, windowDaysBefore } =
      this.paroleStore.config.docketConfig;
    if (windowDaysAfter === undefined) return hearings;

    // hearingDate is an ISO YYYY-MM-DD string, which orders correctly as a
    // plain string compare -- no Date parsing, no timezone questions.
    const firstDay = formatDateToISO(
      subDays(startOfToday(), windowDaysBefore ?? 0),
    );
    const lastDay = formatDateToISO(addDays(startOfToday(), windowDaysAfter));
    return hearings.filter(
      (hearing) =>
        hearing.hearingDate >= firstDay && hearing.hearingDate <= lastDay,
    );
  }

  /**
   * The docket's rows: the hearings in the window, each with where the
   * resident's report stands once the statuses load. A hearing with no
   * record id has no status, because the profile can't start a report for it.
   */
  private get docketRows(): Array<ParoleDocketRow> {
    const reports = this.reportsByRecordId;
    if (!this.readsReportStatuses || !reports) return this.hearingsInWindow;
    return this.hearingsInWindow.map((hearing) =>
      hearing.recordId
        ? {
            ...hearing,
            reportStatus: reportDocketStatus(
              reports.get(hearing.recordId)?.latestReport,
              hearing.hearingDate,
            ),
          }
        : hearing,
    );
  }

  /** Whether the docket shows the Status column, so it loads the statuses. */
  private get readsReportStatuses(): boolean {
    return this.docketColumns.some(
      (column) => column.format === "reportStatus",
    );
  }

  /** Loads the parent report documents of the residents in the window. */
  private async populateReportStatuses(): Promise<void> {
    const recordIds = this.hearingsInWindow.flatMap((hearing) =>
      hearing.recordId ? [hearing.recordId] : [],
    );
    const reports =
      await this.paroleStore.rootStore.firestoreStore.getParoleBoardReportsForResidents(
        recordIds,
      );
    runInAction(() => {
      this.reportsByRecordId = reports;
    });
  }

  private uniqueValues(field: "facility" | "hearingType"): Array<string> {
    return Array.from(new Set(this.docketRows.map((row) => row[field])));
  }

  setSearchQuery(query: string): void {
    this.searchQuery = query;
  }

  get docketSubheading(): string | undefined {
    return this.paroleStore.config.docketConfig.subheading;
  }

  get docketSearchEnabled(): boolean {
    return Boolean(this.paroleStore.config.docketConfig.searchEnabled);
  }

  get docketPaginationEnabled(): boolean {
    return Boolean(this.paroleStore.config.docketConfig.paginationEnabled);
  }

  /** The tenant's own name for the DOC ID, taken from its docId column. */
  get docketIdLabel(): string {
    return (
      this.docketColumns.find((column) => column.format === "docId")?.header ??
      "DOC ID"
    );
  }

  /**
   * The tenant's columns that this user sees. A column restricted to a feature
   * variant needs it on, and a reportStatus column needs a user who edits
   * parole board reports, because only they can read the report documents.
   */
  get docketColumns(): ReadonlyArray<ParoleDocketColumn> {
    const { userStore } = this.paroleStore.rootStore;
    return this.paroleStore.config.docketConfig.columns.filter((column) => {
      const variant = column.restrictedToFeatureVariant;
      if (variant && !userStore.activeFeatureVariants[variant]) return false;
      return (
        column.format !== "reportStatus" || userStore.canEditParoleBoardReports
      );
    });
  }

  trackFilterDropdownOpened(): void {
    // No analytics tracking for the Parole docket yet.
  }

  numItems(type: FilterType, field: FilterField, option: FilterOption): number {
    if (type !== "parole") return 0;

    return this.docketRows.filter(
      (row) => row[field as ParoleDocketFilterField] === option.value,
    ).length;
  }

  get filteredHearings(): Array<ParoleDocketRow> {
    const selected = this.filterStore.selectedFilters;
    const query = this.searchQuery.trim().toLowerCase();
    return this.docketRows.filter((hearing) => {
      if (
        query &&
        !hearing.individualName.toLowerCase().includes(query) &&
        // Matched against the "DOC-"-prefixed display form of the id that's
        // actually on screen (displayId, not the routing pseudonymizedId) so
        // typing what the user sees still matches.
        !formatDocId(hearing.displayId).toLowerCase().includes(query)
      )
        return false;

      return Object.entries(selected).every(([field, values]) => {
        if (!values || values.length === 0) return true;
        const value = hearing[field as ParoleDocketFilterField];
        return value !== undefined && values.includes(value);
      });
    });
  }

  get totalHearingsCount(): number {
    return this.docketRows.length;
  }
}
