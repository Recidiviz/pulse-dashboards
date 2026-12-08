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

import type { CalendarConfig } from "~@parole-board/common";
import {
  ClientRecord,
  LocationRecord,
  MilestoneType,
  ParoleHearing,
  ParoleRiskTool,
  StaffRecord,
  SystemId,
  WorkflowsResidentRecord,
} from "~datatypes";
import { FirestoreCollectionName } from "~firestore-config";
import {
  type LibertyPopulationSnapshotRecord,
  type PersonLevelDataRecord,
  type PopulationProjectionTimeSeriesRecord,
  type PrisonPopulationPersonLevelRecord,
  type PrisonPopulationSnapshotRecord,
  type SnapshotDataRecord,
  type SupervisionPopulationSnapshotRecord,
  type TimeSeriesDataRecord,
} from "~shared-pathways";

import { SupervisionTaskUpdate } from "../../FirestoreStore";
import type { ParoleBoardReportDocketStatus } from "../../ParoleStore/report/reportStatus";
import { RootStore } from "../../RootStore";
import {
  FeatureVariant,
  FeatureVariantRecord,
  TenantConfigId,
  TenantId,
} from "../../RootStore/types";
import { Leaves } from "../../utils/typeUtils";
import type {
  Client,
  StaffFilterFunction,
  SupervisionTask,
} from "../../WorkflowsStore";
import type { Task } from "../../WorkflowsStore/Task/Task";
import type {
  SnoozeOptions,
  SupervisionTaskRecord,
  SupervisionTaskType,
} from "../../WorkflowsStore/Task/types";
import { PaletteKey } from "../BadgePill/BadgePill";
import { VitalsMetric } from "../PageVitals/types";
import { TableColumns } from "../types/charts";
import { Navigation } from "../types/navigation";
import { WorkflowsPathSection } from "../views";
import { ClientDetailComponentName } from "../WorkflowsJusticeInvolvedPersonProfile/OpportunityProfile";
import { SupervisionTaskCategory } from "../WorkflowsTasks/fixtures";
import { TaskTableColumnId } from "../WorkflowsTasks/TasksTable";

export type TenantConfig<TENANT_ID extends TenantConfigId> = {
  name: string;
  stateCode: string;
  domain?: string;
  DOCName?: string;
  internalSystemName?: string;
  availableStateCodes: TenantId[];
  navigation?: Navigation;
  featureVariants?: FeatureVariantRecord; // default values for all users in this tenant
  facilitiesDisplayIdCopy?: string;
  supervisionDisplayIdCopy?: string;

  // Product-specific settings
  enableUserRestrictions: boolean; // used for Lantern
  vitalsMetrics?: VitalsMetric[];
  tableColumns?: TableColumns; // used for Pathways
  pathwaysNameOverride?: "Pathways" | "System-Level Trends";

  // Workflows
  workflowsSupportedSystems?: SystemId[];
  workflowsSystemConfigs?: {
    INCARCERATION?: WorkflowsSystemConfig<WorkflowsResidentRecord, TENANT_ID>;
    SUPERVISION?: WorkflowsSystemConfig<ClientRecord, TENANT_ID>;
  };
  workflowsHomepage?: WorkflowsPathSection;
  workflowsHomepageName?: string;
  workflowsTasksConfig?: WorkflowsTasksConfig;
  workflowsOpportunityFilterConfig?: FilterConfig;
  workflowsMethodologyUrl?: string;
  milestoneTypes?: MilestoneType[];
  releaseDateCopyOverride?: string;
  supervisionEndCopyOverride?: string;
  incarcerationStaffTitleOverride?: string;
  assignedToCopy?: string;
  custodyLevelCopy?: Record<string, string>;

  // Client Profile
  clientProfileConfig?: {
    sections: ClientDetailComponentName[];
    rightColumnSections?: ClientDetailComponentName[];
  };

  // Session
  sessionTimeoutMinutes?: number;

  // Insights
  insightsLaunchedDistricts?: string[];
  insightsLanternState?: boolean;
  insightsUnitState?: boolean;
  // For Last Login Module. Number of days without a login where we flag someone for not having logged in in that amount of time
  insightsNumDaysWithoutLogin?: number;
  directorDashboard?: {
    navTitle: string;
    lookerDashboard: string;
  };

  // Parole
  paroleConfig?: ParoleConfig;
  calendarConfig?: CalendarConfig;
};

/**
 * One row of the Parole docket table: the hearing, and for a user who sees the
 * Status column, where the resident's report stands for it.
 */
export type ParoleDocketRow = ParoleHearing & {
  reportStatus?: ParoleBoardReportDocketStatus;
};

/**
 * One column of the Parole docket table: its header, the ParoleDocketRow field
 * it reads, and how that value is drawn. A reportStatus column shows only to
 * users who edit parole board reports.
 */
export type ParoleDocketColumn = {
  header: string;
  field: keyof ParoleDocketRow;
  format?: "docId" | "month" | "date" | "reportStatus";
  sortable?: boolean;
  /** Shows the column only to users with this feature variant on. */
  restrictedToFeatureVariant?: FeatureVariant;
};

/** The Parole docket page's per-tenant settings. */
export type ParoleDocketConfig = {
  /**
   * The table's columns, in display order. Every tenant states its own --
   * each heads and orders them differently, and a shared default would
   * quietly give a new tenant another state's wording.
   */
  columns: ReadonlyArray<ParoleDocketColumn>;
  /** Subheading shown under the table's title. Omit to hide it. */
  subheading?: string;
  /** Enables the table's name/DOC ID search input. Omit to hide it. */
  searchEnabled?: boolean;
  /** Splits the table into pages of 10, 25, or 50 rows. Omit to show all rows. */
  paginationEnabled?: boolean;
  /**
   * How many days ahead the docket looks. A hearing outside the window --
   * before `windowDaysBefore` days ago, or past this many days out -- is left
   * off the docket, so the filter dropdowns and total count match what the
   * table shows. Omit to show every hearing. Keep `subheading` in agreement
   * with this if the tenant sets one.
   */
  windowDaysAfter?: number;
  /**
   * How many days before today the window starts. Only takes effect alongside
   * `windowDaysAfter` -- omit (or leave at the default of 0) to start the
   * window at today.
   */
  windowDaysBefore?: number;
};

/**
 * State-specific behavior for the Parole case profile page. Required for any
 * tenant with Parole nav enabled
 */
export type ParoleConfig = {
  /** How this tenant's Parole docket page reads. */
  docketConfig: ParoleDocketConfig;
  /** State-specific config for the Institutional Conduct History section. */
  conductHistoryConfig: ParoleConductHistoryConfig;
  /**
   * Absent for any tenant that hasn't opted into the redesigned Risk Score
   * Trajectory section (raw-score axis, CARAS component list, custom
   * aggregate-view label/tool-subset) -- UsCoRiskAssessmentSection falls back to
   * its original LSI/PIT/CARAS/SRT, percent-of-max, CARAS-bar-chart behavior
   * when this is unset.
   */
  riskAssessmentConfig?: ParoleRiskAssessmentConfig;
};

export type ParoleConductHistoryConfig = {
  /** A mapping from ParoleConductRecord.severity to a PaletteKey for the severity tag. */
  classificationColors: Record<string, PaletteKey>;
  /**
   * Calendar years of conduct history the section shows inline. Defaults to
   * `DEFAULT_CONDUCT_HISTORY_YEARS` if omitted.
   */
  visibleYears?: number;
};

export type ParoleRiskAssessmentConfig = {
  // Tools this tenant's Risk Score Trajectory section shows a legend
  // button/line for, in display order.
  tools: Array<ParoleRiskTool>;
  // The subset of `tools` (and the label) shown for the trajectory chart's
  // aggregate view, when no single tool is selected.
  aggregateView: { label: string; tools: Array<ParoleRiskTool> };
};

/**
 * Describes the filtering we do when reading staff from firestore.
 * The user may only see caseloads where the value of the filterField is one of the filterValues.
 */
export type StaffFilter = {
  filterField: keyof StaffRecord;
  filterValues: string[];
};

export interface FilterConfig {
  filters?: FilterSection[];
}

export interface WorkflowsTasksConfig extends FilterConfig {
  collection: FirestoreCollectionName;
  methodologyUrl?: string;
  /**
   * When set, a snooze reason becomes mandatory for snoozes longer than this
   * many days (and for permanent snoozes); shorter snoozes keep the reason
   * optional. Only takes effect alongside the `taskSnoozeReason` feature
   * variant. Left unset for tenants that don't require a reason.
   */
  snoozeReasonRequiredOverDays?: number;
  tasks: {
    [K in SupervisionTaskType]?: {
      constructor: new (
        rootStore: RootStore,
        task: SupervisionTaskRecord<K>,
        person: Client,
        updates?: SupervisionTaskUpdate[K],
      ) => Task<K>;
      snoozeForOptionsInDays?: Array<SnoozeOptions>;
    };
  };
  columns?: TaskTableColumnId[];
  sideBarComponents?: ClientDetailComponentName[];
  categories?: SupervisionTaskCategory[];
  pageDescriptionMarkdown?: string;
}

export type TaskFilterValue = string | boolean;
export type FilterOption = {
  value: TaskFilterValue;
  label?: string;
  shortLabel?: string;
};
export type FilterFieldForPerson = keyof Client;
export type FilterFieldForTask = keyof SupervisionTask;
export type FilterFieldForOpportunity = string;
export type FilterField =
  | FilterFieldForPerson
  | FilterFieldForTask
  | FilterFieldForOpportunity;
export type FilterType =
  | "person"
  | "task"
  | "opportunity"
  | "usNcRNA"
  | "parole";

export type FilterSection<T extends FilterType = FilterType> = {
  title: string;
  type: T;
  field: FilterField;
  options: FilterOption[];
  /**
   * When true (and the `dynamicFilters` feature variant is on), the section's
   * `options` are extended with any values found in the caseload data that the
   * static config is missing — see `TasksFilterStore.dynamicOptionsForField`.
   * Only safe for person-typed fields whose config `field` matches the `Client`
   * getter read by both filter matching (`personMatchesFilters`) and the option
   * counts (`numItems`). `caseType` qualifies for US_MO because `Client.caseType`
   * and `Client.caseTypeForFilter` only diverge for US_TX.
   */
  dynamic?: boolean;
};

export type SearchConfig<R, T extends TenantConfigId> = {
  searchType: SearchType;
  searchField: Leaves<R & { metadata: { stateCode: T } }> & string[];
  searchTitle: string;
  searchTitleIgnoreCase?: boolean;
  searchOp?: "in" | "array-contains-any";
  onlySurfaceEligible?: boolean;
  restrictedToFeatureVariant?: FeatureVariant;
};

export type WorkflowsSystemConfig<R, T extends TenantConfigId> = {
  search: SearchConfig<R, T>[];
  staffFilterFn?: StaffFilterFunction;
  // TODO(OBT-49983): Temporary cap on FACILITY_UNIT search selections, added
  // as a mitigation for OBT-48882. Remove once the Typesense-backed search
  // refactor ships. See `SearchStore.capFacilityUnitSelections`.
  maxFacilityUnitSearchIds?: number;
};

export type AnyWorkflowsSystemConfig =
  | WorkflowsSystemConfig<ClientRecord, any>
  | WorkflowsSystemConfig<WorkflowsResidentRecord, any>;

export type SearchIcon = "flag";

export type Searchable = {
  searchLabel: string;
  searchId: string;
  icon?: SearchIcon;
};

export type SearchableGroup = {
  groupLabel: string;
  searchables: Searchable[];
};

/**
 * What the caseload search bar has selected: every caseload the user can see,
 * or the officers, locations, and caseloads with the given search ids.
 */
export type CaseloadSearchSelection =
  | { kind: "all" }
  | { kind: "ids"; ids: string[] };

// The backend that runs a caseload search.
export type SearchEngine = "FIRESTORE" | "TYPESENSE";

export type SearchType =
  | "OFFICER"
  | "INCARCERATION_OFFICER"
  | "CASELOAD"
  | "DISTRICT"
  | "FACILITY"
  | "FACILITY_UNIT"
  | "US_ID_CRC_FACILITY"
  | "ALL";

export const locationIdsBySearchType = {
  DISTRICT: "districtId",
  FACILITY: "facilityId",
  FACILITY_UNIT: "facilityUnitId",
  US_ID_CRC_FACILITY: "crcFacilityId",
} as const satisfies Partial<Record<SearchType, LocationRecord["idType"]>>;

export type LocationSearchType = keyof typeof locationIdsBySearchType;

// Schema-level mapping from SearchType to the Typesense collection that
// serves its dropdown options. Not tenant-configurable — every SearchType
// deterministically maps to one collection. Absent entries (ALL, CASELOAD)
// aren't wired for Typesense; the Typesense search function skips them.
export const collectionsBySearchType = {
  OFFICER: "supervisionStaff",
  INCARCERATION_OFFICER: "incarcerationStaff",
  DISTRICT: "locations",
  FACILITY: "locations",
  FACILITY_UNIT: "locations",
  US_ID_CRC_FACILITY: "locations",
} as const satisfies Partial<
  Record<SearchType, "supervisionStaff" | "incarcerationStaff" | "locations">
>;

export type UsTnCompliantReportingWorkflowsImpactRecord = {
  stateCode: string;
  supervisionDistrict: string;
  districtName: string;
  variantId: string;
  variantDate: Date;
  startDate: Date;
  endDate: Date;
  monthsSinceTreatment: number;
  avgDailyPopulation: number;
  avgPopulationLimitedSupervisionLevel: number;
};

export type VitalsTimeSeriesRecord = {
  date: string;
  entityId: string;
  metric: string;
  value: number;
  monthlyAvg: number;
  parentMonthlyAvg?: number;
};

export type MetricValueAccessor =
  | "overall"
  | "timelyDischarge"
  | "timelyContact"
  | "timelyContactDueDateBased"
  | "timelyRiskAssessment"
  | "timelyDowngrade";

export type VitalsSummaryRecord = {
  entityId: string;
  entityName: string; // i.e. "North Dakota" or "Oakes"
  entityType: EntityType;
  parentEntityId: string;
  overall: number;
  overall30Day: number;
  overall90Day: number;
  timelyDischarge: number;
  timelyContact: number;
  timelyContactDueDateBased: number;
  timelyRiskAssessment: number;
  timelyDowngrade: number;
};

export type EntityType = keyof typeof ENTITY_TYPES;
export const ENTITY_TYPES = {
  STATE: "STATE",
  LEVEL_1_SUPERVISION_LOCATION: "LEVEL_1_SUPERVISION_LOCATION",
  LEVEL_2_SUPERVISION_LOCATION: "LEVEL_2_SUPERVISION_LOCATION",
  PO: "PO",
} as const;

/**
 * Staff-level MetricRecord includes pathways records, vitals records,
 * and workflows impact records. The pathways record types are imported
 * from ~shared-pathways.
 */
export type MetricRecord =
  | PopulationProjectionTimeSeriesRecord
  | VitalsSummaryRecord
  | VitalsTimeSeriesRecord
  | PrisonPopulationSnapshotRecord
  | SupervisionPopulationSnapshotRecord
  | PrisonPopulationPersonLevelRecord
  | LibertyPopulationSnapshotRecord
  | TimeSeriesDataRecord
  | SnapshotDataRecord
  | PersonLevelDataRecord
  | UsTnCompliantReportingWorkflowsImpactRecord;

export type NewBackendMetricMetadata = {
  lastUpdated: string;
  dynamicFilterOptions: string;
};

export type NewBackendRecord<RecordType extends MetricRecord> = {
  data: RecordType[];
  metadata: NewBackendMetricMetadata;
};
