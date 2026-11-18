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

import { useState } from "react";
import { View } from "react-native";

import { getPersonType } from "~@meetings/app/entities/person";
import {
  SuccessPlannerCard,
  SuccessPlannerDrawer,
  useSuccessPlanner,
} from "~@meetings/app/entities/success-planner";
import { useAnalytics } from "~@meetings/app/shared/analytics";
import { Person } from "~@meetings/app/shared/api";

import { SendSuccessPlannerButton } from "./SendSuccessPlannerButton";

export function ProfileSuccessPlanner({ person }: { person: Person }) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const { planner } = useSuccessPlanner(
    person.pseudonymizedId,
    getPersonType(person) === "client",
  );
  const { track } = useAnalytics();

  if (!planner) return null;

  return (
    <View className="gap-3 px-4 pt-4 md:px-0">
      <SuccessPlannerCard
        planner={planner}
        onOpen={() => {
          track("success_planner_opened", {
            personId: person.personId.toString(),
            source: "profile",
          });
          setIsDrawerOpen(true);
        }}
        secondaryAction={
          <SendSuccessPlannerButton person={person} allowResend />
        }
      />
      {isDrawerOpen && (
        <SuccessPlannerDrawer
          person={person}
          planner={planner}
          onClose={() => setIsDrawerOpen(false)}
        />
      )}
    </View>
  );
}
