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

import { Storage } from "@google-cloud/storage";
import { z, type ZodIssue } from "zod";

import {
  createInMemoryResidentSource,
  InMemoryResidentSourceOptions,
} from "./inMemoryResidentSource";
import { isoDateSchema, RecordSchema } from "./residents.schema";
import type { ResidentRecord, ResidentSource } from "./residents.types";

/** How long a source trusts the object it loaded before checking for a new one. */
export const DEFAULT_GCS_CHECK_INTERVAL_MS = 60_000;

/**
 * Returns the schema of a state's residents file: the date its sentence data
 * was synced and every resident, each matching detailSchema. The pre-upload
 * check uses it; createGcsResidentSource validates the same shape one
 * resident at a time.
 */
export function residentsFileSchema<TDetail extends ResidentRecord>(
  detailSchema: RecordSchema<TDetail>,
) {
  return z.object({
    lastSyncedDate: isoDateSchema,
    residents: z.array(detailSchema),
  });
}

/** One version of a GCS object, as a generation number and a way to read it. */
export type GcsObjectReader = {
  /** The object's current generation. Rejects when the object is missing. */
  currentGeneration(): Promise<string>;
  /** The contents of the object at generation. */
  read(generation: string): Promise<Buffer>;
};

/**
 * Returns the bucket and object name of uri, such as
 * gs://my-bucket/us_nv/residents.json. Throws when uri is not a gs:// URI
 * naming an object.
 */
export function parseGcsUri(uri: string): {
  bucketName: string;
  objectName: string;
} {
  const match = /^gs:\/\/([^/]+)\/(.+)$/.exec(uri);
  if (!match) {
    throw new Error("The residents file URI must look like gs://bucket/object");
  }
  const [, bucketName, objectName] = match;
  return { bucketName, objectName };
}

/**
 * Returns a reader for the object at uri, authenticated as the server's
 * service account, or as the developer's application default credentials
 * when run locally.
 */
export function createGcsObjectReader(
  uri: string,
  storage: Storage = new Storage(),
): GcsObjectReader {
  const { bucketName, objectName } = parseGcsUri(uri);
  const bucket = storage.bucket(bucketName);
  return {
    async currentGeneration() {
      const [metadata] = await bucket.file(objectName).getMetadata();
      return String(metadata.generation);
    },
    async read(generation) {
      // Pinning the generation reads the version whose generation was just
      // checked, even if a newer upload lands in between.
      const [contents] = await bucket
        .file(objectName, { generation })
        .download();
      return contents;
    },
  };
}

export type GcsResidentSourceOptions<
  TSortKey extends string,
  TSummary extends ResidentRecord,
  TDetail extends ResidentRecord,
> = Omit<
  InMemoryResidentSourceOptions<TSortKey, TSummary, TDetail>,
  "residents" | "lastSyncedDate"
> & {
  /** The residents file, holding { lastSyncedDate, residents }. */
  reader: GcsObjectReader;
  /** Everything the state's resident page shows, which each resident must match. */
  detailSchema: RecordSchema<TDetail>;
  /** How long to trust a loaded file before checking for a new upload. */
  checkIntervalMs?: number;
  /** The current time in milliseconds, replaceable in tests. */
  now?: () => number;
};

/**
 * The generation a source last loaded, when it last confirmed that generation
 * was current, and either the source serving it or why it couldn't be loaded.
 */
type CheckedFile<
  TSortKey extends string,
  TSummary extends ResidentRecord,
  TDetail extends ResidentRecord,
> = { generation: string; checkedAt: number } & (
  | { source: ResidentSource<TSortKey, TSummary, TDetail> }
  | { error: Error }
);

// How many failing paths a validation error lists. The paths name only array
// indexes and field names, never values.
const MAX_PATHS_IN_ERROR = 5;

/** Returns the error for a residents file that failed validation in issues. */
function validationError(generation: string, issues: ZodIssue[]): Error {
  const paths = issues
    .slice(0, MAX_PATHS_IN_ERROR)
    .map((issue) => issue.path.join("."));
  return new Error(
    `The residents file at generation ${generation} failed validation in ` +
      `${issues.length} place(s), including: ${paths.join(", ")}`,
  );
}

/**
 * Returns a source that serves the residents in a JSON file in GCS, written
 * by the state's calculation script and uploaded by hand. The file looks like:
 *
 *   {
 *     "lastSyncedDate": "2026-11-29",
 *     "residents": [{ "pseudonymizedId": "a1B2c3", ... }, ...]
 *   }
 *
 * It searches, sorts, and pages the way createInMemoryResidentSource does.
 * A new upload goes live without a deploy: once checkIntervalMs has passed,
 * the next request checks the object's generation and loads it if it changed.
 *
 * It fails closed. When the object is missing, unreadable, not JSON, fails
 * the schema, or repeats a pseudonymized ID, every request rejects until a
 * good file is uploaded; the source never serves the previous file or
 * anything else in its place. Errors name what failed and where, never a
 * value from the file, since the file holds people's names and IDs.
 */
export function createGcsResidentSource<
  TSortKey extends string,
  TSummary extends ResidentRecord,
  TDetail extends ResidentRecord,
>({
  reader,
  detailSchema,
  checkIntervalMs = DEFAULT_GCS_CHECK_INTERVAL_MS,
  now = Date.now,
  ...inMemoryOptions
}: GcsResidentSourceOptions<TSortKey, TSummary, TDetail>): ResidentSource<
  TSortKey,
  TSummary,
  TDetail
> {
  // The residents are validated one at a time in load(). z.custom passes the
  // file's residents array through as is, where z.array would copy it, so
  // load() can replace each resident in place and no other array keeps the
  // unvalidated residents in memory.
  const fileEnvelopeSchema = z.object({
    lastSyncedDate: isoDateSchema,
    residents: z.custom<unknown[]>((value) => Array.isArray(value)),
  });

  let latest: CheckedFile<TSortKey, TSummary, TDetail> | undefined;
  // Requests that arrive while a check is running share it.
  let pendingCheck:
    | Promise<ResidentSource<TSortKey, TSummary, TDetail>>
    | undefined;

  /**
   * Returns the parsed JSON of the residents file at generation. Its bytes and
   * text go out of scope when it returns.
   */
  async function readJson(generation: string): Promise<unknown> {
    const text = (await reader.read(generation)).toString("utf-8");
    try {
      return JSON.parse(text);
    } catch {
      // JSON.parse's message quotes the text around the error, so it isn't
      // passed on.
      throw new Error(
        `The residents file at generation ${generation} is not valid JSON`,
      );
    }
  }

  /**
   * Returns the residents file at generation, validated. The file is about
   * 100 MB for Nevada, so this keeps one copy of each resident in memory:
   * each one is validated on its own and replaced in the file's array by its
   * parsed copy, rather than the whole file being copied by one parse.
   */
  async function load(generation: string) {
    const envelope = fileEnvelopeSchema.safeParse(await readJson(generation));
    if (!envelope.success) {
      throw validationError(generation, envelope.error.issues);
    }
    const { lastSyncedDate, residents } = envelope.data;
    const issues: ZodIssue[] = [];
    residents.forEach((resident, index) => {
      const result = detailSchema.safeParse(resident);
      if (result.success) {
        residents[index] = result.data;
      } else {
        issues.push(
          ...result.error.issues.map((issue) => ({
            ...issue,
            path: ["residents", index, ...issue.path],
          })),
        );
      }
    });
    if (issues.length > 0) throw validationError(generation, issues);
    // The schema's inferred type can't be resolved for a generic TDetail.
    const validResidents = residents as TDetail[];
    const ids = new Set(validResidents.map((r) => r.pseudonymizedId));
    if (ids.size !== validResidents.length) {
      throw new Error(
        `The residents file at generation ${generation} repeats a pseudonymized ID`,
      );
    }
    return { lastSyncedDate, residents: validResidents };
  }

  function served(file: CheckedFile<TSortKey, TSummary, TDetail>) {
    if ("error" in file) throw file.error;
    return file.source;
  }

  async function check(): Promise<ResidentSource<TSortKey, TSummary, TDetail>> {
    const generation = await reader.currentGeneration();
    if (latest?.generation === generation && "source" in latest) {
      latest.checkedAt = now();
      return latest.source;
    }
    // Dropping the old file before loading the new one means the two are
    // never in memory together, and that a failed load can't leave the old
    // file served in place of the one that failed.
    latest = undefined;
    try {
      const { residents, lastSyncedDate } = await load(generation);
      latest = {
        generation,
        checkedAt: now(),
        source: createInMemoryResidentSource({
          ...inMemoryOptions,
          residents,
          lastSyncedDate,
        }),
      };
    } catch (error) {
      // Until the next check, requests reject with this error instead of each
      // reading the 100 MB file again. The next check reads it again even if
      // its generation is unchanged, since a failed read may not recur.
      latest = {
        generation,
        checkedAt: now(),
        error: error instanceof Error ? error : new Error(String(error)),
      };
    }
    return served(latest);
  }

  async function currentSource() {
    if (latest && now() - latest.checkedAt < checkIntervalMs) {
      return served(latest);
    }
    pendingCheck ??= check().finally(() => {
      pendingCheck = undefined;
    });
    return pendingCheck;
  }

  return {
    async searchResidents(request) {
      return (await currentSource()).searchResidents(request);
    },
    async getResident(pseudonymizedId) {
      return (await currentSource()).getResident(pseudonymizedId);
    },
  };
}
