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

import { ReactNode, useCallback } from "react";
import { useInView } from "react-intersection-observer";
import {
  Platform,
  type ScrollViewInstance,
  View,
  type ViewInstance,
} from "react-native";

import { Tab } from "./MeetingTabs";

const isWeb = Platform.OS === "web";

const sectionId = (tab: Tab) => `meeting-section-${tab.replace(/\s+/g, "-")}`;

// React Native types getScrollableNode as a native node handle, but
// react-native-web returns the scroll container's DOM element.
const getScrollableElement = (
  scrollView: ScrollViewInstance | null,
): HTMLElement | null =>
  (scrollView?.getScrollableNode() as unknown as HTMLElement | undefined) ??
  null;

export const scrollToSection = (
  tab: Tab,
  scrollView: ScrollViewInstance | null,
) => {
  if (!isWeb) return;
  getScrollableElement(scrollView)
    ?.querySelector(`#${sectionId(tab)}`)
    ?.scrollIntoView({ behavior: "smooth", block: "start" });
};

type Props = {
  tab: Tab;
  scrollView: ScrollViewInstance | null;
  onVisible: (tab: Tab) => void;
  children: ReactNode;
};

export const ScrollSection = ({
  tab,
  scrollView,
  onVisible,
  children,
}: Props) => {
  const scrollRoot = isWeb ? getScrollableElement(scrollView) : null;

  const { ref: observeElement } = useInView({
    root: scrollRoot,
    skip: !scrollRoot,
    rootMargin: "0px 0px -80% 0px",
    onChange: (inView) => {
      if (inView) onVisible(tab);
    },
  });

  const ref = useCallback(
    (view: ViewInstance | null) =>
      observeElement(view as unknown as Element | null),
    [observeElement],
  );

  return (
    <View id={sectionId(tab)} ref={ref}>
      {children}
    </View>
  );
};
