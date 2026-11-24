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
  september2026Config,
  september2026MonthDetail,
} from "~@parole-board/common/fixtures";

import {
  allHearingOptions,
  hearingChoices,
  parseChoice,
} from "../hearingChoices";

const { entries } = september2026MonthDetail;

describe("hearingChoices", () => {
  test("groups the kinds with no resource, then the resources, by sortOrder", () => {
    const reversed = {
      kinds: [...september2026Config.kinds].reverse(),
      resources: [...september2026Config.resources].reverse(),
    };

    const [boardSessions, facilities] = hearingChoices(reversed, [], null);

    expect(boardSessions.label).toBe("Board sessions");
    expect(boardSessions.options).toEqual([
      {
        value: "kind:FULL_BOARD",
        label: "Full Board",
        kindId: "kind-full-board",
        resourceId: null,
        disabled: false,
      },
      {
        value: "kind:BUSINESS_MEETING",
        label: "Business Mtg",
        kindId: "kind-business-meeting",
        resourceId: null,
        disabled: false,
      },
    ]);
    expect(facilities.label).toBe("Facilities");
    expect(facilities.options.map(({ resourceId }) => resourceId)).toEqual(
      september2026Config.resources.map(({ id }) => id),
    );
    expect(facilities.options[0]).toEqual({
      value: "resource:resource-ACC",
      label: "ACC — Arrowhead Correctional Center",
      kindId: "kind-hearing",
      resourceId: "resource-ACC",
      disabled: false,
    });
  });

  test("shows the label alone when a resource has no full name or it matches", () => {
    const [first] = september2026Config.resources;
    const [, facilities] = hearingChoices(
      {
        kinds: september2026Config.kinds,
        resources: [
          { ...first, name: null },
          { ...first, id: "resource-same", name: first.label, sortOrder: 2 },
        ],
      },
      [],
      null,
    );

    expect(facilities.options.map(({ label }) => label)).toEqual([
      "ACC",
      "ACC",
    ]);
  });

  test("disables the slots that already have an entry on the date", () => {
    const groups = hearingChoices(september2026Config, entries, "2026-09-14");

    expect(
      allHearingOptions(groups)
        .filter(({ disabled }) => disabled)
        .map(({ value }) => value),
    ).toEqual(["resource:resource-DENCOM WTM BDY", "resource:resource-FCF"]);
  });

  test("counts a cancelled entry as taking its slot", () => {
    const cancelled = entries.map((entry) =>
      entry.date === "2026-09-25" ? { ...entry, cancelled: true } : entry,
    );

    const [boardSessions] = hearingChoices(
      september2026Config,
      cancelled,
      "2026-09-25",
    );

    expect(boardSessions.options.map(({ disabled }) => disabled)).toEqual([
      true,
      true,
    ]);
  });

  test("disables nothing with no date", () => {
    const groups = hearingChoices(september2026Config, entries, null);

    expect(allHearingOptions(groups).some(({ disabled }) => disabled)).toBe(
      false,
    );
  });

  test("offers no facilities when no kind takes a resource", () => {
    const [, facilities] = hearingChoices(
      {
        ...september2026Config,
        kinds: september2026Config.kinds.filter((k) => !k.requiresResource),
      },
      [],
      null,
    );

    expect(facilities.options).toEqual([]);
  });
});

describe("parseChoice", () => {
  test("reads board sessions and facilities, and nothing else", () => {
    expect(parseChoice("kind:FULL_BOARD")).toEqual({
      type: "boardSession",
      kindCode: "FULL_BOARD",
    });
    expect(parseChoice("resource:resource-FCF")).toEqual({
      type: "facility",
      resourceId: "resource-FCF",
    });
    expect(parseChoice("FCF")).toBeNull();
  });
});
