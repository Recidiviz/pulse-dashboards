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

import type { Storage } from "@google-cloud/storage";
import { z } from "zod";

import {
  createGcsObjectReader,
  createGcsResidentSource,
  GcsObjectReader,
  parseGcsUri,
} from "./gcsResidentSource";
import type { ResidentSearchRequest } from "./residents.schema";

// All residents here are synthetic.
const testResidentSchema = z.object({
  pseudonymizedId: z.string(),
  name: z.string(),
});
type TestResident = z.infer<typeof testResidentSchema>;

const search: ResidentSearchRequest<"NAME"> = {
  query: "",
  sortKey: "NAME",
  sortDirection: "ASC",
  page: 1,
};

function fileContents(
  residents: unknown[],
  lastSyncedDate = "2026-11-29",
): Buffer {
  return Buffer.from(JSON.stringify({ lastSyncedDate, residents }));
}

/**
 * A reader serving the given generations, which the test can replace to
 * simulate an upload. currentGeneration is the last key of generations.
 */
function fakeReader(generations: Record<string, Buffer>) {
  const reader = {
    generations,
    currentGeneration: vi.fn(async () => {
      const keys = Object.keys(reader.generations);
      if (keys.length === 0) throw new Error("No such object");
      return keys[keys.length - 1];
    }),
    read: vi.fn(async (generation: string) => reader.generations[generation]),
  };
  return reader;
}

function sourceFor(reader: GcsObjectReader, now: () => number = () => 0) {
  return createGcsResidentSource<"NAME", TestResident, TestResident>({
    reader,
    detailSchema: testResidentSchema,
    checkIntervalMs: 1000,
    now,
    toSummary: (r) => r,
    searchableFields: (r) => [r.name],
    sortValue: (r) => r.name,
  });
}

describe("createGcsResidentSource", () => {
  it("serves the residents and sync date in the file", async () => {
    const reader = fakeReader({
      "1": fileContents([
        { pseudonymizedId: "p-2", name: "Ben Alvarez" },
        { pseudonymizedId: "p-1", name: "Ada Okafor" },
      ]),
    });
    const source = sourceFor(reader);

    const page = await source.searchResidents(search);
    expect(page.residents.map((r) => r.pseudonymizedId)).toEqual([
      "p-1",
      "p-2",
    ]);
    expect(page.lastSyncedDate).toBe("2026-11-29");
    expect(await source.getResident("p-2")).toEqual({
      resident: { pseudonymizedId: "p-2", name: "Ben Alvarez" },
      lastSyncedDate: "2026-11-29",
    });
    expect(await source.getResident("p-9")).toBeUndefined();
  });

  it("checks for a new upload only after the check interval", async () => {
    let time = 0;
    const reader = fakeReader({
      "1": fileContents([{ pseudonymizedId: "p-1", name: "Ada Okafor" }]),
    });
    const source = sourceFor(reader, () => time);
    await source.searchResidents(search);

    reader.generations = {
      ...reader.generations,
      "2": fileContents([{ pseudonymizedId: "p-2", name: "Ben Alvarez" }]),
    };
    time = 999;
    expect(await source.getResident("p-2")).toBeUndefined();
    expect(reader.currentGeneration).toHaveBeenCalledTimes(1);

    time = 1000;
    expect(await source.getResident("p-2")).toBeDefined();
    expect(reader.read).toHaveBeenLastCalledWith("2");
  });

  it("doesn't re-read the file when its generation hasn't changed", async () => {
    let time = 0;
    const reader = fakeReader({
      "1": fileContents([{ pseudonymizedId: "p-1", name: "Ada Okafor" }]),
    });
    const source = sourceFor(reader, () => time);
    await source.searchResidents(search);
    time = 5000;
    await source.searchResidents(search);

    expect(reader.currentGeneration).toHaveBeenCalledTimes(2);
    expect(reader.read).toHaveBeenCalledTimes(1);
  });

  it("shares one load between concurrent requests", async () => {
    const reader = fakeReader({
      "1": fileContents([{ pseudonymizedId: "p-1", name: "Ada Okafor" }]),
    });
    const source = sourceFor(reader);

    await Promise.all([
      source.searchResidents(search),
      source.getResident("p-1"),
    ]);
    expect(reader.read).toHaveBeenCalledTimes(1);
  });

  it("rejects when the object is missing", async () => {
    const source = sourceFor(fakeReader({}));

    await expect(source.searchResidents(search)).rejects.toThrow(
      "No such object",
    );
  });

  it("rejects a file that isn't JSON without quoting it", async () => {
    const source = sourceFor(
      fakeReader({ "7": Buffer.from('{"residents": [Ada Okafor') }),
    );

    const error = await source.searchResidents(search).catch((e) => e);
    expect(error.message).toBe(
      "The residents file at generation 7 is not valid JSON",
    );
  });

  it("rejects a file that fails the schema, naming paths but no values", async () => {
    const source = sourceFor(
      fakeReader({
        "3": fileContents([
          { pseudonymizedId: "p-1", name: "Ada Okafor" },
          { pseudonymizedId: "p-2", name: 12345 },
        ]),
      }),
    );

    const error = await source.searchResidents(search).catch((e) => e);
    expect(error.message).toBe(
      "The residents file at generation 3 failed validation in 1 place(s), " +
        "including: residents.1.name",
    );
    expect(error.message).not.toContain("12345");
  });

  it("rejects a file that repeats a pseudonymized ID", async () => {
    const source = sourceFor(
      fakeReader({
        "4": fileContents([
          { pseudonymizedId: "p-1", name: "Ada Okafor" },
          { pseudonymizedId: "p-1", name: "Ben Alvarez" },
        ]),
      }),
    );

    await expect(source.searchResidents(search)).rejects.toThrow(
      "The residents file at generation 4 repeats a pseudonymized ID",
    );
  });

  it("stops serving the old file when a new upload is bad", async () => {
    let time = 0;
    const reader = fakeReader({
      "1": fileContents([{ pseudonymizedId: "p-1", name: "Ada Okafor" }]),
    });
    const source = sourceFor(reader, () => time);
    await source.searchResidents(search);

    reader.generations = { ...reader.generations, "2": Buffer.from("{") };
    time = 1000;
    await expect(source.getResident("p-1")).rejects.toThrow("not valid JSON");
    await expect(source.getResident("p-1")).rejects.toThrow("not valid JSON");
    expect(reader.read).toHaveBeenCalledTimes(2);
  });

  it("reads a bad file again only after the check interval", async () => {
    let time = 0;
    const reader = fakeReader({ "2": Buffer.from("{") });
    const source = sourceFor(reader, () => time);

    await expect(source.searchResidents(search)).rejects.toThrow(
      "not valid JSON",
    );
    time = 999;
    await expect(source.searchResidents(search)).rejects.toThrow(
      "not valid JSON",
    );
    expect(reader.read).toHaveBeenCalledTimes(1);

    time = 1000;
    await expect(source.searchResidents(search)).rejects.toThrow(
      "not valid JSON",
    );
    expect(reader.read).toHaveBeenCalledTimes(2);
  });

  it("serves a good upload that replaces a bad one", async () => {
    let time = 0;
    const reader = fakeReader({ "2": Buffer.from("{") });
    const source = sourceFor(reader, () => time);
    await expect(source.searchResidents(search)).rejects.toThrow(
      "not valid JSON",
    );

    reader.generations = {
      ...reader.generations,
      "3": fileContents([{ pseudonymizedId: "p-1", name: "Ada Okafor" }]),
    };
    time = 1000;
    expect(await source.getResident("p-1")).toBeDefined();
  });

  it("passes on an error reading the file", async () => {
    const reader = fakeReader({ "5": Buffer.from("{}") });
    reader.read.mockRejectedValue(new Error("403 Forbidden"));
    const source = sourceFor(reader);

    await expect(source.searchResidents(search)).rejects.toThrow(
      "403 Forbidden",
    );
  });

  it("rejects a file whose sync date or residents list is malformed", async () => {
    const source = sourceFor(
      fakeReader({ "6": Buffer.from('{"residents": "Ada Okafor"}') }),
    );

    const error = await source.searchResidents(search).catch((e) => e);
    expect(error.message).toBe(
      "The residents file at generation 6 failed validation in 2 place(s), " +
        "including: lastSyncedDate, residents",
    );
  });

  it("serves each resident as the schema parsed it", async () => {
    const source = sourceFor(
      fakeReader({
        "1": fileContents([
          { pseudonymizedId: "p-1", name: "Ada Okafor", unused: true },
        ]),
      }),
    );

    expect((await source.getResident("p-1"))?.resident).toEqual({
      pseudonymizedId: "p-1",
      name: "Ada Okafor",
    });
  });
});

describe("parseGcsUri", () => {
  it("splits a gs:// URI into bucket and object", () => {
    expect(parseGcsUri("gs://a-bucket/us_nv/residents.json")).toEqual({
      bucketName: "a-bucket",
      objectName: "us_nv/residents.json",
    });
  });

  it.each(["a-bucket/residents.json", "gs://a-bucket", "gs://a-bucket/"])(
    "rejects %s",
    (uri) => {
      expect(() => parseGcsUri(uri)).toThrow(
        "The residents file URI must look like gs://bucket/object",
      );
    },
  );
});

describe("createGcsObjectReader", () => {
  it("reads the generation it was asked for", async () => {
    const download = vi.fn(async () => [Buffer.from("{}")]);
    const file = vi.fn(() => ({
      getMetadata: async () => [{ generation: 1764400000000001 }],
      download,
    }));
    const bucket = vi.fn(() => ({ file }));
    const reader = createGcsObjectReader("gs://a-bucket/us_nv/residents.json", {
      bucket,
    } as unknown as Storage);

    expect(await reader.currentGeneration()).toBe("1764400000000001");
    expect(await reader.read("1764400000000001")).toEqual(Buffer.from("{}"));
    expect(bucket).toHaveBeenCalledWith("a-bucket");
    expect(file).toHaveBeenLastCalledWith("us_nv/residents.json", {
      generation: "1764400000000001",
    });
  });
});
