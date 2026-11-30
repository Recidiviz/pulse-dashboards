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

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  INTERCOM_ERROR_CODE,
  INTERCOM_ERROR_MESSAGE,
} from "~@idaho-th/trpc/intercom/intercom.constants";
import { upsertContact } from "~@idaho-th/trpc/intercom/intercom.contacts";
import { IntercomApiError } from "~@idaho-th/trpc/intercom/intercom.http";

// The real id for a@b.com: base64 SHA-256 of the email, as the Staff Dashboard uses.
const CONTACT = {
  email: "a@b.com",
  externalId: "+5jUStdQGpWfP09KPwBP4tnlgepiB+IYxLAsCKTXWt8=",
  name: "A",
};

type SearchQuery = { field: string; operator: string; value: string };

function fakeFetch(
  handler: (
    method: string,
    path: string,
    body: Record<string, unknown> | undefined,
  ) => { status: number; body: unknown },
) {
  const calls: Array<{ method: string; path: string }> = [];
  const bodies: Array<Record<string, unknown> | undefined> = [];
  const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const path = new URL(url).pathname;
    calls.push({ method, path });
    const parsed =
      typeof init?.body === "string"
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : undefined;
    bodies.push(parsed);
    const { status, body } = handler(method, path, parsed);
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  });
  return {
    calls,
    bodies,
    options: { token: "t", fetchFn: fetchFn as never },
  };
}

function searchField(body: Record<string, unknown> | undefined): string {
  return (body?.["query"] as SearchQuery | undefined)?.field ?? "";
}

/** The two lookups every unresolved upsert makes before it may create. */
const LOOKUPS = [
  { method: "POST", path: "/contacts/search" },
  { method: "POST", path: "/contacts/search" },
];
const LOOKUP_PATHS = LOOKUPS.map((c) => c.path);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("upsertContact", () => {
  it("writes straight to a known contact id without searching", async () => {
    const { calls, options } = fakeFetch(() => ({
      status: 200,
      body: { id: "ic-1", email: CONTACT.email },
    }));

    const result = await upsertContact(CONTACT, options, "ic-1");

    expect(result).toEqual({
      status: "updated",
      contactId: "ic-1",
      externalId: CONTACT.externalId,
    });
    expect(calls).toEqual([{ method: "PUT", path: "/contacts/ic-1" }]);
  });

  it("creates only after both the external_id and email lookups miss", async () => {
    const { calls, bodies, options } = fakeFetch(() => ({
      status: 200,
      body: { id: "ic-2", email: CONTACT.email },
    }));

    const result = await upsertContact(CONTACT, options);

    expect(result).toEqual({
      status: "created",
      contactId: "ic-2",
      externalId: CONTACT.externalId,
    });
    expect(calls).toEqual([...LOOKUPS, { method: "POST", path: "/contacts" }]);
    expect(bodies.slice(0, 2).map(searchField)).toEqual([
      "external_id",
      "email",
    ]);
  });

  it("adopts an archived pre-external_id contact without rewriting it", async () => {
    const { calls, options } = fakeFetch((method, path) => {
      if (method === "POST" && path === "/contacts") {
        return {
          status: 409,
          body: {
            errors: [
              {
                message:
                  "An archived contact matching those details already exists with id=c0ffee00c0ffee00c0ffee00",
              },
            ],
          },
        };
      }
      if (path === "/contacts/search") return { status: 200, body: {} };
      return {
        status: 200,
        body: {
          id: "c0ffee00c0ffee00c0ffee00",
          email: "a@b.com",
          archived: true,
        },
      };
    });

    const result = await upsertContact(CONTACT, options);

    expect(result).toEqual({
      status: "updated",
      contactId: "c0ffee00c0ffee00c0ffee00",
      externalId: CONTACT.externalId,
    });
    // Read before restore: the unarchive only follows a successful attribution.
    expect(calls).toEqual([
      ...LOOKUPS,
      { method: "POST", path: "/contacts" },
      { method: "POST", path: "/contacts/search" },
      { method: "GET", path: "/contacts/c0ffee00c0ffee00c0ffee00" },
      {
        method: "POST",
        path: "/contacts/c0ffee00c0ffee00c0ffee00/unarchive",
      },
    ]);
    // Adopted, not overwritten: no PUT anywhere in the exchange.
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("adopts across a case difference in the stored address", async () => {
    const { calls, options } = fakeFetch((method, path) => {
      if (method === "POST" && path === "/contacts") {
        return {
          status: 409,
          body: {
            errors: [
              { message: "already exists with id=cafe01cafe01cafe01cafe01" },
            ],
          },
        };
      }
      if (path === "/contacts/search") return { status: 200, body: {} };
      // Intercom returns the address in whatever case it was stored in; our input
      // is normalized. A raw comparison would refuse this legitimate adoption.
      return {
        status: 200,
        body: { id: "cafe01cafe01cafe01cafe01", email: "A@B.CoM" },
      };
    });

    await expect(upsertContact(CONTACT, options)).resolves.toEqual({
      status: "updated",
      contactId: "cafe01cafe01cafe01cafe01",
      externalId: CONTACT.externalId,
    });
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("refuses to adopt an external_id-less contact holding a different address", async () => {
    const { calls, options } = fakeFetch((method, path) => {
      if (method === "POST" && path === "/contacts") {
        return {
          status: 409,
          body: {
            errors: [
              { message: "already exists with id=dead01dead01dead01dead01" },
            ],
          },
        };
      }
      if (path === "/contacts/search") return { status: 200, body: {} };
      // Attributable to nobody, and not the address we intend to mail. Adopting
      // it would point every future send for this provider at someone else.
      return {
        status: 200,
        body: { id: "dead01dead01dead01dead01", email: "someone-else@b.com" },
      };
    });

    await expect(upsertContact(CONTACT, options)).rejects.toMatchObject({
      code: INTERCOM_ERROR_CODE.CONTACT_EMAIL_MISMATCH,
      retryable: false,
    });
    // Refused without writing: no PUT, and the id is never adopted.
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("refuses to adopt a contact with no address at all", async () => {
    const { options } = fakeFetch((method, path) => {
      if (method === "POST" && path === "/contacts") {
        return {
          status: 409,
          body: {
            errors: [
              { message: "already exists with id=beef01beef01beef01beef01" },
            ],
          },
        };
      }
      if (path === "/contacts/search") return { status: 200, body: {} };
      return { status: 200, body: { id: "beef01beef01beef01beef01" } };
    });

    await expect(upsertContact(CONTACT, options)).rejects.toMatchObject({
      code: INTERCOM_ERROR_CODE.CONTACT_EMAIL_MISMATCH,
    });
  });

  it("re-archives a restored contact whose address turns out to be someone else's", async () => {
    const { calls, options } = fakeFetch((method, path) => {
      if (method === "POST" && path === "/contacts") {
        return {
          status: 409,
          body: {
            errors: [
              {
                message:
                  "An archived contact matching those details already exists with id=f00d01f00d01f00d01f00d01",
              },
            ],
          },
        };
      }
      if (path === "/contacts/search") return { status: 200, body: {} };
      if (path.endsWith("/unarchive")) return { status: 200, body: {} };
      if (path.endsWith("/archive")) return { status: 200, body: {} };
      // Only readable once restored, and then it is not ours to mail.
      if (method === "GET") {
        return calls.some((c) => c.path.endsWith("/unarchive"))
          ? {
              status: 200,
              body: { id: "f00d01f00d01f00d01f00d01", email: "other@b.com" },
            }
          : { status: 404, body: {} };
      }
      return { status: 200, body: {} };
    });

    await expect(upsertContact(CONTACT, options)).rejects.toMatchObject({
      code: INTERCOM_ERROR_CODE.CONTACT_EMAIL_MISMATCH,
    });
    // The one state change it could not avoid is reverted.
    expect(calls.map((c) => c.path)).toContain(
      "/contacts/f00d01f00d01f00d01f00d01/archive",
    );
  });

  it("refuses to write to a contact whose external_id is another identity's", async () => {
    const { calls, options } = fakeFetch((method, path) => {
      if (method === "POST" && path === "/contacts") {
        return {
          status: 409,
          body: {
            errors: [
              {
                message:
                  "A contact matching those details already exists with id=deadbeefdeadbeefdeadbeef",
              },
            ],
          },
        };
      }
      if (path === "/contacts/search") return { status: 200, body: {} };
      return {
        status: 200,
        body: {
          id: "deadbeefdeadbeefdeadbeef",
          external_id: "staff:cm-9",
          email: CONTACT.email,
        },
      };
    });

    await expect(upsertContact(CONTACT, options)).rejects.toMatchObject({
      code: INTERCOM_ERROR_CODE.CONTACT_OWNED_BY_ANOTHER_IDENTITY,
      retryable: false,
    });
    // The case manager's contact is read and then left exactly as it was.
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
    expect(calls.some((c) => c.path.endsWith("/unarchive"))).toBe(false);
  });

  it("re-archives a restored contact it turns out not to own", async () => {
    const conflictId = "deadbeefdeadbeefdeadbeef";
    let restored = false;
    const { calls, options } = fakeFetch((method, path) => {
      if (method === "POST" && path === "/contacts") {
        return {
          status: 409,
          body: {
            errors: [
              {
                message: `An archived contact matching those details already exists with id=${conflictId}`,
              },
            ],
          },
        };
      }
      if (path === "/contacts/search") return { status: 200, body: {} };
      if (path === `/contacts/${conflictId}/unarchive`) {
        restored = true;
        return { status: 200, body: { id: conflictId } };
      }
      if (path === `/contacts/${conflictId}/archive`) {
        restored = false;
        return { status: 200, body: { id: conflictId } };
      }
      // Archived contacts are not served, so ownership is only readable once
      // the contact has been restored.
      if (!restored) {
        return { status: 404, body: { errors: [{ message: "not_found" }] } };
      }
      return {
        status: 200,
        body: {
          id: conflictId,
          external_id: "staff:cm-9",
          email: CONTACT.email,
        },
      };
    });

    await expect(upsertContact(CONTACT, options)).rejects.toMatchObject({
      code: INTERCOM_ERROR_CODE.CONTACT_OWNED_BY_ANOTHER_IDENTITY,
      retryable: false,
    });
    // Restored only to read it, then put back: the workspace ends as it began.
    expect(calls.map((c) => c.path)).toEqual([
      ...LOOKUP_PATHS,
      "/contacts",
      "/contacts/search",
      `/contacts/${conflictId}`,
      `/contacts/${conflictId}/unarchive`,
      `/contacts/${conflictId}`,
      `/contacts/${conflictId}/archive`,
    ]);
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
    expect(restored).toBe(false);
  });

  it("pushes DB values when the named contact carries our own external_id", async () => {
    const { calls, options } = fakeFetch((method, path) => {
      if (method === "POST" && path === "/contacts") {
        return {
          status: 409,
          body: {
            errors: [
              {
                message:
                  "A contact matching those details already exists with id=1c9f00dbeef1",
              },
            ],
          },
        };
      }
      if (path === "/contacts/search") return { status: 200, body: {} };
      return {
        status: 200,
        body: {
          id: "1c9f00dbeef1",
          external_id: CONTACT.externalId,
          email: "old@b.com",
        },
      };
    });

    const result = await upsertContact(CONTACT, options);

    expect(result).toEqual({
      status: "updated",
      contactId: "1c9f00dbeef1",
      externalId: CONTACT.externalId,
    });
    // Ours, so the stale email is repaired from the database.
    expect(calls).toContainEqual({
      method: "PUT",
      path: "/contacts/1c9f00dbeef1",
    });
  });

  it("surfaces the original 409 when the named contact cannot be read back", async () => {
    const { calls, options } = fakeFetch((method, path) => {
      if (method === "POST" && path === "/contacts") {
        return {
          status: 409,
          body: {
            errors: [
              {
                message:
                  "A contact matching those details already exists with id=vanished",
              },
            ],
          },
        };
      }
      if (path === "/contacts/search") return { status: 200, body: {} };
      return { status: 404, body: { errors: [{ message: "not_found" }] } };
    });

    await expect(upsertContact(CONTACT, options)).rejects.toMatchObject({
      status: 409,
      code: INTERCOM_ERROR_CODE.CONFLICT,
    });
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("reports a terminal cause when the conflicting contact cannot be restored", async () => {
    const { options } = fakeFetch((method, path) => {
      if (method === "POST" && path === "/contacts") {
        return {
          status: 409,
          body: {
            errors: [
              {
                message:
                  "An archived contact matching those details already exists with id=c0ffee00c0ffee00c0ffee00",
              },
            ],
          },
        };
      }
      if (path === "/contacts/search") return { status: 200, body: {} };
      // Intercom will not serve a contact awaiting permanent deletion, so the
      // restore attempt is the only thing that can report why.
      if (!path.endsWith("/unarchive")) {
        return { status: 404, body: { errors: [{ message: "not_found" }] } };
      }
      return {
        status: 400,
        body: {
          errors: [
            {
              message:
                "User has been marked for permanent deletion and is not restorable.",
            },
          ],
        },
      };
    });

    await expect(upsertContact(CONTACT, options)).rejects.toMatchObject({
      message:
        INTERCOM_ERROR_MESSAGE[INTERCOM_ERROR_CODE.CONTACT_PENDING_DELETION],
      code: INTERCOM_ERROR_CODE.CONTACT_PENDING_DELETION,
      retryable: false,
    });
  });

  it("falls back to search when the 409 names no contact id", async () => {
    // A concurrent sync created the contact between our lookups and our create.
    let created = false;
    const { calls, options } = fakeFetch((method, path) => {
      if (method === "POST" && path === "/contacts") {
        created = true;
        return { status: 409, body: { errors: [{ message: "exists" }] } };
      }
      if (path === "/contacts/search") {
        return {
          status: 200,
          body: created ? { data: [{ id: "ic-3" }] } : { data: [] },
        };
      }
      return { status: 200, body: { id: "ic-3" } };
    });

    const result = await upsertContact(CONTACT, options);

    expect(result).toEqual({
      status: "updated",
      contactId: "ic-3",
      externalId: CONTACT.externalId,
    });
    expect(calls.map((c) => c.path)).toEqual([
      ...LOOKUP_PATHS,
      "/contacts",
      "/contacts/search",
      "/contacts/ic-3",
    ]);
  });

  it("recovers by creating when the stored id is stale (404)", async () => {
    const { calls, options } = fakeFetch((method, path) => {
      if (method === "PUT" && path === "/contacts/gone") {
        return { status: 404, body: { errors: [{ message: "not_found" }] } };
      }
      return { status: 200, body: { id: "ic-4" } };
    });

    const result = await upsertContact(CONTACT, options, "gone");

    expect(result).toEqual({
      status: "created",
      contactId: "ic-4",
      externalId: CONTACT.externalId,
    });
    expect(calls.map((c) => c.path)).toEqual([
      "/contacts/gone",
      ...LOOKUP_PATHS,
      "/contacts",
    ]);
  });

  it("resolves afresh when the stored contact was merged away (410)", async () => {
    const { calls, options } = fakeFetch((method, path) => {
      if (method === "PUT" && path === "/contacts/merged") {
        return { status: 410, body: { errors: [{ message: "gone" }] } };
      }
      return { status: 200, body: { id: "ic-6" } };
    });

    await expect(upsertContact(CONTACT, options, "merged")).resolves.toEqual({
      status: "created",
      contactId: "ic-6",
      externalId: CONTACT.externalId,
    });
    expect(calls.map((c) => c.path)).toEqual([
      "/contacts/merged",
      ...LOOKUP_PATHS,
      "/contacts",
    ]);
  });

  it("resolves afresh when the stored contact has been archived", async () => {
    const { calls, options } = fakeFetch((method, path) => {
      if (method === "PUT" && path === "/contacts/archived-dup") {
        return {
          status: 200,
          body: { id: "archived-dup", email: CONTACT.email, archived: true },
        };
      }
      return { status: 200, body: { id: "ic-7" } };
    });

    const result = await upsertContact(CONTACT, options, "archived-dup");

    expect(result.contactId).toBe("ic-7");
    expect(calls.map((c) => c.path)).toEqual([
      "/contacts/archived-dup",
      ...LOOKUP_PATHS,
      "/contacts",
    ]);
  });

  it("propagates a non-404 failure on the known-id write", async () => {
    const { calls, options } = fakeFetch(() => ({
      status: 403,
      body: { errors: [{ message: "forbidden" }] },
    }));

    await expect(
      upsertContact(CONTACT, options, "ic-5"),
    ).rejects.toBeInstanceOf(IntercomApiError);
    // Must not silently fall through to creating a duplicate contact.
    expect(calls).toEqual([{ method: "PUT", path: "/contacts/ic-5" }]);
  });
});

describe("upsertContact — never creating a second profile", () => {
  // The Staff Dashboard hashes the address as typed at login, so a capitalised
  // login gives a real email-hash id that is not ours.
  const ORIGINAL_ID = "vdYJ2WaRlI1PWv1qIpVa5r7SgRqfDHZqvZvt4XlNjOU=";

  /** Search answers keyed by the field searched; every other call echoes ok. */
  function workspace(byField: { external_id?: unknown[]; email?: unknown[] }) {
    return fakeFetch((method, path, body) => {
      if (path === "/contacts/search") {
        const field = searchField(body) as keyof typeof byField;
        return { status: 200, body: { data: byField[field] ?? [] } };
      }
      if (method === "PUT") {
        return {
          status: 200,
          body: {
            id: path.split("/").at(-1),
            external_id: body?.["external_id"],
          },
        };
      }
      return { status: 200, body: { id: "should-not-create" } };
    });
  }

  it("updates the contact that already carries our id, without an email lookup", async () => {
    const { calls, options } = workspace({
      external_id: [{ id: "mine", external_id: CONTACT.externalId }],
    });

    await expect(upsertContact(CONTACT, options)).resolves.toEqual({
      status: "updated",
      contactId: "mine",
      externalId: CONTACT.externalId,
    });
    expect(calls).toEqual([
      { method: "POST", path: "/contacts/search" },
      { method: "PUT", path: "/contacts/mine" },
    ]);
  });

  it("adopts the Staff Dashboard's contact and keeps its external_id", async () => {
    const { calls, bodies, options } = workspace({
      email: [
        {
          id: "original",
          role: "user",
          external_id: ORIGINAL_ID,
          email: "A@B.com",
        },
      ],
    });

    await expect(upsertContact(CONTACT, options)).resolves.toEqual({
      status: "updated",
      contactId: "original",
      externalId: ORIGINAL_ID,
    });
    expect(calls).toEqual([
      ...LOOKUPS,
      { method: "PUT", path: "/contacts/original" },
    ]);
    // Rewriting another app's id would detach that app's Messenger.
    expect(bodies.at(-1)).not.toHaveProperty("external_id");
  });

  it("looks the email up in its normalized form", async () => {
    const { bodies, options } = workspace({});

    await upsertContact({ ...CONTACT, email: "  A@B.com " }, options);

    const emailSearch = bodies.find((b) => searchField(b) === "email");
    expect((emailSearch?.["query"] as SearchQuery).value).toBe("a@b.com");
  });

  it("re-keys a contact Idaho TH created under a legacy staff: id", async () => {
    const { calls, bodies, options } = workspace({
      email: [{ id: "legacy", role: "user", external_id: "staff:abc123" }],
    });

    await expect(upsertContact(CONTACT, options)).resolves.toEqual({
      status: "updated",
      contactId: "legacy",
      externalId: CONTACT.externalId,
    });
    expect(
      calls.some((c) => c.method === "POST" && c.path === "/contacts"),
    ).toBe(false);
    expect(bodies.at(-1)).toMatchObject({ external_id: CONTACT.externalId });
  });

  it("gives an id to a matching contact that has none", async () => {
    const { bodies, options } = workspace({
      email: [{ id: "bare", role: "user", external_id: null }],
    });

    await expect(upsertContact(CONTACT, options)).resolves.toMatchObject({
      contactId: "bare",
      externalId: CONTACT.externalId,
    });
    expect(bodies.at(-1)).toMatchObject({ external_id: CONTACT.externalId });
  });

  it("prefers the original contact over Idaho TH's legacy duplicates", async () => {
    const { calls, options } = workspace({
      email: [
        { id: "dup-staff", role: "user", external_id: "staff:abc123" },
        { id: "original", role: "user", external_id: ORIGINAL_ID },
        { id: "dup-provider", role: "user", external_id: "provider:p1" },
      ],
    });

    await expect(upsertContact(CONTACT, options)).resolves.toMatchObject({
      contactId: "original",
      externalId: ORIGINAL_ID,
    });
    // The duplicates are left for the data clean-up, not touched here.
    expect(calls.filter((c) => c.method === "PUT")).toEqual([
      { method: "PUT", path: "/contacts/original" },
    ]);
  });

  it("refuses rather than guesses when two contacts could be the person", async () => {
    const { calls, options } = workspace({
      email: [
        { id: "one", role: "user", external_id: "id-one=" },
        { id: "two", role: "user", external_id: "id-two=" },
      ],
    });

    await expect(upsertContact(CONTACT, options)).rejects.toMatchObject({
      code: INTERCOM_ERROR_CODE.CONTACT_AMBIGUOUS,
      retryable: false,
    });
    expect(
      calls.some((c) => c.method !== "POST" || c.path !== "/contacts/search"),
    ).toBe(false);
  });

  describe("when only Idaho TH's own legacy contacts match", () => {
    const STAFF_ROW = { ...CONTACT, legacyExternalId: "staff:abc123" };
    const PROVIDER_ROW = { ...CONTACT, legacyExternalId: "provider:p1" };
    const BOTH_ROLES = [
      // Seen most recently, but it is the other role's contact.
      {
        id: "dup-provider",
        role: "user",
        external_id: "provider:p1",
        last_seen_at: 300,
      },
      {
        id: "dup-staff",
        role: "user",
        external_id: "staff:abc123",
        last_seen_at: 200,
      },
    ];

    it("re-keys a staff row's own staff: contact", async () => {
      const { calls, bodies, options } = workspace({ email: BOTH_ROLES });

      await expect(upsertContact(STAFF_ROW, options)).resolves.toEqual({
        status: "updated",
        contactId: "dup-staff",
        externalId: CONTACT.externalId,
      });
      expect(calls.at(-1)).toEqual({
        method: "PUT",
        path: "/contacts/dup-staff",
      });
      expect(bodies.at(-1)).toMatchObject({ external_id: CONTACT.externalId });
      // Never create a third contact for the same person.
      expect(
        calls.some((c) => c.method === "POST" && c.path === "/contacts"),
      ).toBe(false);
    });

    it("re-keys a provider row's own provider: contact", async () => {
      const { calls, options } = workspace({ email: BOTH_ROLES });

      await expect(upsertContact(PROVIDER_ROW, options)).resolves.toMatchObject(
        { contactId: "dup-provider", externalId: CONTACT.externalId },
      );
      expect(calls.filter((c) => c.method === "PUT")).toEqual([
        { method: "PUT", path: "/contacts/dup-provider" },
      ]);
    });

    it("ignores a lead that shares the email, then picks the row's own", async () => {
      const { calls, options } = workspace({
        email: [
          { id: "visitor", role: "lead", external_id: "1dd58d78-uuid" },
          ...BOTH_ROLES,
        ],
      });

      await expect(upsertContact(STAFF_ROW, options)).resolves.toMatchObject({
        contactId: "dup-staff",
      });
      expect(calls.some((c) => c.path === "/contacts/visitor")).toBe(false);
    });

    it("refuses when several match and none is the row's own", async () => {
      const { calls, options } = workspace({
        email: [
          // A pseudonymizedId that changed since: neither is this row's id.
          {
            id: "older",
            role: "user",
            external_id: "staff:old-1",
            last_seen_at: 100,
          },
          {
            id: "newer",
            role: "user",
            external_id: "staff:old-2",
            last_seen_at: 900,
          },
        ],
      });

      await expect(upsertContact(STAFF_ROW, options)).rejects.toMatchObject({
        code: INTERCOM_ERROR_CODE.CONTACT_AMBIGUOUS,
      });
      expect(
        calls.some((c) => c.method !== "POST" || c.path !== "/contacts/search"),
      ).toBe(false);
    });

    it("adopts the only legacy contact even when it is not the row's own", async () => {
      const { options } = workspace({
        email: [{ id: "only", role: "user", external_id: "staff:old-1" }],
      });

      await expect(upsertContact(STAFF_ROW, options)).resolves.toMatchObject({
        contactId: "only",
        externalId: CONTACT.externalId,
      });
    });

    it("never sends the legacy id to Intercom", async () => {
      const { bodies, options } = workspace({ email: BOTH_ROLES });

      await upsertContact(STAFF_ROW, options);

      for (const body of bodies) {
        expect(JSON.stringify(body ?? {})).not.toContain("legacyExternalId");
      }
    });

    it("still prefers another app's contact over the row's own legacy one", async () => {
      const { options } = workspace({
        email: [
          ...BOTH_ROLES,
          { id: "original", role: "user", external_id: ORIGINAL_ID },
        ],
      });

      await expect(upsertContact(STAFF_ROW, options)).resolves.toMatchObject({
        contactId: "original",
        externalId: ORIGINAL_ID,
      });
    });
  });

  describe("ranking the profiles an email matches", () => {
    const STAFF_ROW = { ...CONTACT, legacyExternalId: "staff:abc123" };
    const PROVIDER_ROW = { ...CONTACT, legacyExternalId: "provider:p1" };
    const VISITOR_UUID = {
      id: "visitor-user",
      role: "user",
      external_id: "ccd60281-f5a0-4bc1-8980-982ba898b4a1",
      last_seen_at: 999,
    };
    const OWN_STAFF = {
      id: "own-staff",
      role: "user",
      external_id: "staff:abc123",
      last_seen_at: 100,
    };
    const OWN_PROVIDER = {
      id: "own-provider",
      role: "user",
      external_id: "provider:p1",
      last_seen_at: 200,
    };
    const IMPORTED = {
      id: "imported",
      role: "user",
      external_id: null,
      created_at: 50,
    };

    it("re-keys the row's own legacy profile rather than adopt a UUID one", async () => {
      const { calls, bodies, options } = workspace({
        email: [VISITOR_UUID, OWN_STAFF],
      });

      await expect(upsertContact(STAFF_ROW, options)).resolves.toEqual({
        status: "updated",
        contactId: "own-staff",
        externalId: CONTACT.externalId,
      });
      expect(bodies.at(-1)).toMatchObject({ external_id: CONTACT.externalId });
      // The UUID profile is left exactly as it was.
      expect(calls.some((c) => c.path === "/contacts/visitor-user")).toBe(
        false,
      );
    });

    it("re-keys a provider row's own profile out of UUID + staff: + provider:", async () => {
      const { calls, options } = workspace({
        email: [VISITOR_UUID, OWN_STAFF, OWN_PROVIDER],
      });

      await expect(upsertContact(PROVIDER_ROW, options)).resolves.toMatchObject(
        { contactId: "own-provider", externalId: CONTACT.externalId },
      );
      expect(calls.filter((c) => c.method === "PUT")).toEqual([
        { method: "PUT", path: "/contacts/own-provider" },
      ]);
    });

    it("adopts a UUID profile, keeping its id, when nothing else matches", async () => {
      const { bodies, options } = workspace({ email: [VISITOR_UUID] });

      await expect(upsertContact(STAFF_ROW, options)).resolves.toEqual({
        status: "updated",
        contactId: "visitor-user",
        externalId: VISITOR_UUID.external_id,
      });
      expect(bodies.at(-1)).not.toHaveProperty("external_id");
    });

    it("joins an imported no-id profile ahead of the row's own legacy one", async () => {
      const { calls, bodies, options } = workspace({
        email: [OWN_STAFF, IMPORTED],
      });

      await expect(upsertContact(STAFF_ROW, options)).resolves.toMatchObject({
        contactId: "imported",
        externalId: CONTACT.externalId,
      });
      // Given our id, so the Staff Dashboard lands on it too.
      expect(bodies.at(-1)).toMatchObject({ external_id: CONTACT.externalId });
      expect(calls.some((c) => c.path === "/contacts/own-staff")).toBe(false);
    });

    it("refuses when several imported no-id profiles match", async () => {
      const { calls, options } = workspace({
        email: [
          IMPORTED,
          { ...IMPORTED, id: "imported-later", created_at: 80 },
        ],
      });

      await expect(upsertContact(CONTACT, options)).rejects.toMatchObject({
        code: INTERCOM_ERROR_CODE.CONTACT_AMBIGUOUS,
      });
      expect(calls.some((c) => c.method === "PUT")).toBe(false);
    });

    it("keeps the Staff Dashboard profile ahead of every other kind", async () => {
      const { options } = workspace({
        email: [
          VISITOR_UUID,
          IMPORTED,
          OWN_STAFF,
          { id: "original", role: "user", external_id: ORIGINAL_ID },
        ],
      });

      await expect(upsertContact(STAFF_ROW, options)).resolves.toMatchObject({
        contactId: "original",
        externalId: ORIGINAL_ID,
      });
    });

    it("refuses when two Staff Dashboard profiles share the email", async () => {
      const { calls, options } = workspace({
        email: [
          { id: "one", role: "user", external_id: ORIGINAL_ID },
          {
            id: "two",
            role: "user",
            external_id: CONTACT.externalId.replace("+5", "+6"),
          },
          OWN_STAFF,
        ],
      });

      await expect(upsertContact(STAFF_ROW, options)).rejects.toMatchObject({
        code: INTERCOM_ERROR_CODE.CONTACT_AMBIGUOUS,
      });
      expect(calls.some((c) => c.method === "PUT")).toBe(false);
    });

    it("refuses when only two UUID-style profiles match", async () => {
      const { options } = workspace({
        email: [
          VISITOR_UUID,
          {
            ...VISITOR_UUID,
            id: "visitor-2",
            external_id: "auth0|5f0353d5b07e",
          },
        ],
      });

      await expect(upsertContact(STAFF_ROW, options)).rejects.toMatchObject({
        code: INTERCOM_ERROR_CODE.CONTACT_AMBIGUOUS,
      });
    });
  });

  describe("syncing the provider's name", () => {
    const putBodies = (
      calls: Array<{ method: string }>,
      bodies: Array<Record<string, unknown> | undefined>,
    ) => bodies.filter((_b, i) => calls[i]?.method === "PUT");

    it("renames a profile found by our id", async () => {
      const { calls, bodies, options } = workspace({
        external_id: [
          { id: "mine", external_id: CONTACT.externalId, name: "Old Name" },
        ],
      });

      await upsertContact(CONTACT, options);

      expect(putBodies(calls, bodies)).toEqual([
        { email: CONTACT.email, name: CONTACT.name },
      ]);
    });

    it("renames a Staff Dashboard profile found by email, keeping its id", async () => {
      const { calls, bodies, options } = workspace({
        email: [
          {
            id: "original",
            role: "user",
            external_id: ORIGINAL_ID,
            name: "Old Name",
          },
        ],
      });

      await upsertContact(CONTACT, options);

      expect(putBodies(calls, bodies)).toEqual([
        { email: CONTACT.email, name: CONTACT.name },
      ]);
    });

    it("renames an imported profile and gives it our id", async () => {
      const { calls, bodies, options } = workspace({
        email: [
          { id: "imported", role: "user", external_id: null, name: "Imported" },
        ],
      });

      await upsertContact(CONTACT, options);

      expect(putBodies(calls, bodies)).toEqual([
        {
          email: CONTACT.email,
          name: CONTACT.name,
          external_id: CONTACT.externalId,
        },
      ]);
    });

    it("renames the stored contact", async () => {
      const { bodies, options } = fakeFetch(() => ({
        status: 200,
        body: { id: "ic-1", email: CONTACT.email },
      }));

      await upsertContact(CONTACT, options, "ic-1");

      expect(bodies[0]).toEqual({ email: CONTACT.email, name: CONTACT.name });
    });

    it("sends no name when the row has none", async () => {
      const { bodies, options } = fakeFetch(() => ({
        status: 200,
        body: { id: "ic-1", email: CONTACT.email },
      }));

      await upsertContact({ ...CONTACT, name: undefined }, options, "ic-1");

      expect(bodies[0]).toEqual({ email: CONTACT.email });
    });

    it("names a contact it creates", async () => {
      const { calls, bodies, options } = workspace({});

      await upsertContact(CONTACT, options);

      const createBody = bodies[calls.findIndex((c) => c.path === "/contacts")];
      expect(createBody).toMatchObject({ name: CONTACT.name });
    });
  });

  it("ignores leads and archived contacts that share the email", async () => {
    const { calls, options } = workspace({
      email: [
        { id: "visitor", role: "lead", external_id: null },
        { id: "old", role: "user", external_id: ORIGINAL_ID, archived: true },
      ],
    });

    await expect(upsertContact(CONTACT, options)).resolves.toMatchObject({
      status: "created",
    });
    expect(calls.at(-1)).toEqual({ method: "POST", path: "/contacts" });
  });
});
