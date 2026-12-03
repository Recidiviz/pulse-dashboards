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

import { OpportunityConfigurationAPIClient } from "../api/OpportunityConfigurationAPIClient";
import { OpportunityConfigurationStore } from "../OpportunityConfigurationStore";

const post = vi.fn();

function buildClient(userStore: {
  isRecidivizUser: boolean;
  isImpersonating: boolean;
  activeFeatureVariants: Record<string, object>;
}) {
  const store = {
    rootStore: {
      apiStore: { client: { post } },
      userStore,
    },
  } as unknown as OpportunityConfigurationStore;
  return new OpportunityConfigurationAPIClient(store);
}

beforeEach(() => {
  post.mockReset();
  post.mockResolvedValue({ data: { enabledConfigs: {} } });
});

test("sends feature variants in the POST body for Recidiviz users", async () => {
  const client = buildClient({
    isRecidivizUser: true,
    isImpersonating: false,
    activeFeatureVariants: { fvOne: {}, fvTwo: {} },
  });

  await client.fetchForTenantId("US_ID");

  expect(post).toHaveBeenCalledExactlyOnceWith(
    expect.stringMatching(/\/workflows\/US_ID\/opportunities$/),
    { featureVariants: ["fvOne", "fvTwo"] },
  );
});

test("sends feature variants in the POST body when impersonating", async () => {
  const client = buildClient({
    isRecidivizUser: false,
    isImpersonating: true,
    activeFeatureVariants: { fvOne: {} },
  });

  await client.fetchForTenantId("US_ID");

  expect(post).toHaveBeenCalledExactlyOnceWith(expect.any(String), {
    featureVariants: ["fvOne"],
  });
});

test("sends no body for other users", async () => {
  const client = buildClient({
    isRecidivizUser: false,
    isImpersonating: false,
    activeFeatureVariants: { fvOne: {} },
  });

  await client.fetchForTenantId("US_ID");

  expect(post).toHaveBeenCalledExactlyOnceWith(expect.any(String), undefined);
});

test("returns no configs when the request fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  post.mockRejectedValue(new Error("401"));
  const client = buildClient({
    isRecidivizUser: false,
    isImpersonating: false,
    activeFeatureVariants: {},
  });

  expect(await client.fetchForTenantId("US_ID")).toEqual({
    enabledConfigs: {},
  });
});
