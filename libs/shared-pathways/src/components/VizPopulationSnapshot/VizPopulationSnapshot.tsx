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

import { observer } from "mobx-react-lite";
import React, { useEffect, useState } from "react";

import { METRIC_MODES } from "../../constants";
import { Dimension } from "../../dimensions";
import { PopulationFilterLabels } from "../../filters";
import { FiltersStoreBase } from "../../FiltersStoreBase";
import SnapshotMetric from "../../metrics/SnapshotMetric";
import {
  SnapshotDataRecord,
  SupervisionPopulationSnapshotRecord,
} from "../../types";
import { getDimensionLabel, sortByLabel } from "../../utils";
import { NoDataViz } from "../NoDataViz";
import { PopulationSnapshotChart } from "../PopulationSnapshotChart";
import { SnapshotDataPoint } from "../PopulationSnapshotChart/PopulationSnapshotChart";

type VizPopulationSnapshotProps = {
  metric: SnapshotMetric;
  filtersStore: FiltersStoreBase;
  horizontalLabelFormatter?: (label: string) => string;
  wrapHorizontalLabels?: boolean;
  barColor?: string;
  records?: SnapshotDataRecord[];
  title?: string;
  subtitle?: string;
};

const VizPopulationSnapshot: React.FC<VizPopulationSnapshotProps> = ({
  metric,
  filtersStore,
  horizontalLabelFormatter,
  wrapHorizontalLabels,
  barColor,
  records,
  title,
  subtitle,
}) => {
  const {
    filters,
    getFilterLabel,
    getFilterLongLabel,
    currentMetricMode,
    filtersDescription,
  } = filtersStore;
  const {
    dataSeries: allRecords,
    chartTitle: metricTitle,
    accessor,
    chartXAxisTitle,
    enableMetricModeToggle,
    supervisionLevelOrder,
    offenseTypeOrder,
    accessorIsNotFilterType: isNotFilter,
  } = metric;
  const dataSeries = records ?? allRecords;
  const chartTitle = title ?? metricTitle;
  const chartSubtitle = subtitle ?? filtersDescription;
  const isRate =
    currentMetricMode === METRIC_MODES.RATES && enableMetricModeToggle;
  const isSupervisionLevel = accessor === "supervisionLevel";
  const isOffenseType = accessor === "offenseType";

  const [pickedId, setPickedId] = useState<string[]>([]);

  useEffect(() => {
    if (!isNotFilter) {
      const accessorFilter =
        (filters as Record<string, string[]>)[accessor as string] ?? [];
      setPickedId(accessorFilter);
    } else {
      setPickedId([]);
    }
  }, [filters, accessor, isNotFilter]);

  // This means when a filter for the rendered dimension chart is currently filtered
  const isExplicitlyFiltered = pickedId.length > 0 && pickedId[0] !== "ALL";

  const expectedAccessorValues: string[] = (() => {
    if (isNotFilter) return [];
    if (isExplicitlyFiltered) return pickedId;
    const options =
      filtersStore.filterOptions[accessor as keyof PopulationFilterLabels]
        ?.options;
    return options
      ? options.filter((o) => o.value !== "ALL").map((o) => o.value)
      : [];
  })();

  // Allows the chart to render bars with "0" count
  const sourceRecords: SnapshotDataRecord[] =
    expectedAccessorValues.length > 0
      ? expectedAccessorValues.map(
          (value) =>
            dataSeries.find(
              (d: SnapshotDataRecord) =>
                String(
                  (d as Record<string, unknown>)[accessor as string] ?? "",
                ) === value,
            ) ??
            ({
              [accessor as string]: value,
              count: 0,
              populationProportion: "0",
            } as unknown as SnapshotDataRecord),
        )
      : dataSeries;

  const toDataPoint = (
    d: SnapshotDataRecord,
    index: number,
  ): SnapshotDataPoint => {
    const accessorValue = String(
      (d as Record<string, unknown>)[accessor as string] ?? "",
    );
    // A dimension no filter covers can still have labels in the metadata.
    // A value without one shows as itself, so a gap stays visible.
    const metadataLabel = isNotFilter
      ? metric.dimensionValueLabels[accessor as string]?.[accessorValue]
      : undefined;
    const filterLabel = isNotFilter
      ? metadataLabel ?? accessorValue
      : getFilterLabel(
          accessor as keyof PopulationFilterLabels,
          accessorValue,
        ) ?? accessorValue;
    const filterLongLabel = isNotFilter
      ? metadataLabel ?? getDimensionLabel(accessor as Dimension, accessorValue)
      : getFilterLongLabel(
          accessor as keyof PopulationFilterLabels,
          accessorValue,
        );
    const currentValue = isRate
      ? (d as Record<string, unknown>)["populationProportion"]
      : d.count;
    return {
      index,
      accessorValue,
      accessorLabel: filterLabel,
      tooltipLabel: filterLongLabel || filterLabel,
      value: String(currentValue),
    };
  };

  const data = sourceRecords.map(toDataPoint);

  // A chart drawn from a subset of the metric's records is one of several
  // sibling charts, so its labels line up with theirs.
  const leftMarginData = records ? allRecords.map(toDataPoint) : undefined;

  sortByLabel({
    dataPoints: data,
    labelKey: "accessorLabel",
    sortValueKey: metric.isHorizontal ? "value" : undefined,
    desc: metric.isHorizontal,
    valueKey: "accessorValue",
    sortOverride:
      (isSupervisionLevel ? supervisionLevelOrder : undefined) ||
      (isOffenseType ? offenseTypeOrder : undefined),
  });

  const hasNoData = data.every((d) => d.value === "0");

  if (hasNoData) {
    return (
      <NoDataViz
        title={chartTitle}
        subtitle={chartSubtitle}
        latestUpdate={metric.latestUpdateLabel}
        latestUpdatePreposition={metric.latestUpdatePreposition}
        eyebrow={metric.uploadDateLabel}
      />
    );
  }

  return (
    <PopulationSnapshotChart
      metricId={metric.id}
      data={data}
      title={chartTitle}
      subtitle={chartSubtitle}
      latestUpdate={metric.latestUpdateLabel}
      latestUpdatePreposition={metric.latestUpdatePreposition}
      eyebrow={metric.uploadDateLabel}
      chartXAxisTitle={chartXAxisTitle}
      accessor={accessor as string}
      isRate={isRate}
      isHorizontal={metric.isHorizontal}
      rotateLabels={metric.rotateLabels}
      isGeographic={metric.isGeographic}
      dataSeries={dataSeries as SupervisionPopulationSnapshotRecord[]}
      horizontalLabelFormatter={horizontalLabelFormatter}
      wrapHorizontalLabels={wrapHorizontalLabels}
      leftMarginData={leftMarginData}
      barColor={barColor}
    />
  );
};

export default observer(VizPopulationSnapshot);
