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

import clsx from "clsx";
import { ReactNode, useState } from "react";
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  View,
} from "react-native";

import { ResidentFacility } from "~@meetings/app/shared/api";
import { Checkbox } from "~@meetings/app/shared/ui/Checkbox";
import { Typography } from "~@meetings/app/shared/ui/Typography";

import { FacilitySelection, toggleFacility } from "../lib/facilitySelection";

type Props = {
  options: ResidentFacility[];
  selection: FacilitySelection;
  onChange: (selection: FacilitySelection) => void;
  variant: "popover" | "sheet";
};

export function FacilityFilterOptions({
  options,
  selection,
  onChange,
  variant,
}: Props) {
  const isSheet = variant === "sheet";
  const allFacilityIds = options.map((option) => option.facilityId);
  const isAllSelected = selection === null;

  const heading = (
    <Typography
      className={clsx(
        isSheet
          ? "mb-1 text-lg font-semibold text-primary"
          : "px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-secondary",
      )}
    >
      Facility
    </Typography>
  );

  const rows = options.map(({ facilityId, count }, i) => {
    const checked = selection === null || selection.includes(facilityId);
    const toggle = () =>
      onChange(toggleFacility(selection, facilityId, allFacilityIds));
    const isLast = i === options.length - 1;

    return (
      <Pressable
        key={facilityId}
        onPress={toggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={facilityId}
        className={clsx(
          "flex-row items-center gap-2.5",
          isSheet
            ? clsx("min-h-10 border-subtle", !isLast && "border-b")
            : "rounded px-2.5 py-1.5 hover:bg-hover",
        )}
      >
        <Checkbox checked={checked} onCheckedChange={toggle} />
        <Typography
          variant={isSheet ? "body-m-medium" : "body-s-medium"}
          className="flex-1"
          numberOfLines={1}
        >
          {facilityId}
        </Typography>
        <Typography variant="body-s-regular" className="text-secondary">
          {count}
        </Typography>
      </Pressable>
    );
  });

  const toggleAll = (
    <View
      className={clsx(
        "border-t border-subtle",
        isSheet ? "mt-1" : "mx-3.5 mt-1",
      )}
    >
      <Pressable
        onPress={() => onChange(isAllSelected ? [] : null)}
        className={clsx(
          "self-start",
          isSheet ? "min-h-10 justify-center" : "pb-1 pt-2",
        )}
      >
        <Typography className="text-xs font-bold uppercase tracking-wider text-brand">
          {isAllSelected ? "Deselect all" : "Select all"} ({options.length})
        </Typography>
      </Pressable>
    </View>
  );

  if (isSheet) {
    return (
      <View>
        {heading}
        {rows}
        {toggleAll}
      </View>
    );
  }

  return (
    <View className="max-h-[calc(100vh-350px)] min-w-[240px] py-1">
      {heading}
      <ScrollableList>{rows}</ScrollableList>
      {toggleAll}
    </View>
  );
}

function ScrollableList({ children }: { children: ReactNode }) {
  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [scrollY, setScrollY] = useState(0);
  const hasMoreBelow = scrollY + viewportHeight < contentHeight - 1;

  return (
    <View className="relative shrink">
      <ScrollView
        contentContainerClassName="px-1"
        onLayout={(e) => setViewportHeight(e.nativeEvent.layout.height)}
        onContentSizeChange={(_, height) => setContentHeight(height)}
        onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) =>
          setScrollY(e.nativeEvent.contentOffset.y)
        }
        scrollEventThrottle={16}
      >
        {children}
      </ScrollView>
      <View
        pointerEvents="none"
        className={clsx(
          "absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-white to-transparent transition-opacity duration-200",
          hasMoreBelow ? "opacity-100" : "opacity-0",
        )}
      />
    </View>
  );
}
