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

import AsyncStorage from "@react-native-async-storage/async-storage";
import superjson, { type SuperJSONResult } from "superjson";
import { PersistStorage, StorageValue } from "zustand/middleware";

const isSuperJSONResult = (value: unknown): value is SuperJSONResult =>
  typeof value === "object" && value !== null && "json" in value;

/**
 * Returns zustand persist storage for the offline meeting event queue, backed
 * by AsyncStorage and serialized with superjson so that bigint person ids and
 * Dates survive an app restart unchanged.
 */
export const createEventQueueStorage = <T>(): PersistStorage<T> => ({
  getItem: async (name): Promise<StorageValue<T> | null> => {
    const raw = await AsyncStorage.getItem(name);
    if (raw === null) return null;

    const parsed: unknown = JSON.parse(raw);
    // Queues saved before version 2 are plain JSON. zustand calls getItem
    // before migrate, so getItem returns them as is for migrate in
    // useMeetingEventQueue to convert.
    return isSuperJSONResult(parsed)
      ? superjson.deserialize<StorageValue<T>>(parsed)
      : (parsed as StorageValue<T>);
  },
  setItem: async (name, value): Promise<void> => {
    await AsyncStorage.setItem(name, superjson.stringify(value));
  },
  removeItem: async (name): Promise<void> => {
    await AsyncStorage.removeItem(name);
  },
});
