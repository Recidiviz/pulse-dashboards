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

import { createWritebackClient } from "./client";
import { WritebackRequestError } from "./errors";
import type { OmsContactNoteRequest } from "./types";

const BASE_URL = "https://case-triage.example.org";

const NOTE_BODY = "Discussed upcoming travel to visit family.";

const coRequest: OmsContactNoteRequest & { noteBody: string } = {
  stateCode: "US_CO",
  personExternalId: "100234",
  personExternalIdType: "US_CO_OFFENDERID",
  staffId: "B4471",
  staffIdType: "US_CO_DOC_BADGE_NUMBER",
  contactNoteDateTime: "2026-11-20T15:30:00.000Z",
  idempotencyKey: "cm4p8x2kd0001jz08h3v9q7ra",
  noteBody: NOTE_BODY,
};

describe("createWritebackClient", () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  const client = (token: string | null = "case-triage-token") =>
    createWritebackClient({
      baseUrl: BASE_URL,
      getAccessToken: () => Promise.resolve(token ?? undefined),
    });

  const failure = (promise: Promise<unknown>) =>
    promise.then(
      () => {
        throw new Error("expected the request to fail");
      },
      (error: unknown) => error,
    );

  it("posts the body to the state's insert_contact_note route with a Bearer token", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200 });

    await client().postContactNote(coRequest);

    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE_URL}/workflows/external_request/US_CO/insert_contact_note`,
      {
        method: "POST",
        headers: {
          Authorization: "Bearer case-triage-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(coRequest),
      },
    );
  });

  it("does not send the request when there is no token", async () => {
    const error = await failure(client(null).postContactNote(coRequest));
    expect(error).toBeInstanceOf(WritebackRequestError);
    expect(error).toMatchObject({ kind: "not_sent", status: undefined });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not send the request when getting a token fails", async () => {
    const failing = createWritebackClient({
      baseUrl: BASE_URL,
      getAccessToken: () => Promise.reject(new Error("offline")),
    });

    const error = await failure(failing.postContactNote(coRequest));
    expect(error).toBeInstanceOf(WritebackRequestError);
    expect(error).toMatchObject({ kind: "not_sent", status: undefined });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([400, 401, 403, 422])("maps HTTP %i to rejected", async (status) => {
    fetchMock.mockResolvedValue({ ok: false, status });

    const error = await failure(client().postContactNote(coRequest));
    expect(error).toBeInstanceOf(WritebackRequestError);
    expect(error).toMatchObject({ kind: "rejected", status: status });
  });

  it("maps HTTP 409 to conflict", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 409 });

    const error = await failure(client().postContactNote(coRequest));
    expect(error).toBeInstanceOf(WritebackRequestError);
    expect(error).toMatchObject({ kind: "conflict", status: 409 });
  });

  it.each([500, 502, 504])(
    "maps HTTP %i to unknown_outcome",
    async (status) => {
      fetchMock.mockResolvedValue({ ok: false, status });

      const error = await failure(client().postContactNote(coRequest));
      expect(error).toBeInstanceOf(WritebackRequestError);
      expect(error).toMatchObject({ kind: "unknown_outcome", status: status });
    },
  );

  it("maps a network error to unknown_outcome", async () => {
    fetchMock.mockRejectedValue(new TypeError("Network request failed"));

    const error = await failure(client().postContactNote(coRequest));
    expect(error).toBeInstanceOf(WritebackRequestError);
    expect(error).toMatchObject({ kind: "unknown_outcome", status: undefined });
  });

  it("keeps the note text out of the error message", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 422 });

    const error = (await failure(client().postContactNote(coRequest))) as Error;

    expect(error.message).not.toContain(NOTE_BODY);
  });

  describe("getWritebackStatus", () => {
    it("gets the note's status with a Bearer token", async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            status: "SUCCESS",
            updatedAt: "2026-11-20T15:31:12.482915+00:00",
          }),
      });

      await expect(client().getWritebackStatus(coRequest)).resolves.toEqual({
        status: "SUCCESS",
        updatedAt: new Date("2026-11-20T15:31:12.482Z"),
      });
      expect(fetchMock).toHaveBeenCalledWith(
        `${BASE_URL}/workflows/external_request/US_CO/contact_note_status/${coRequest.idempotencyKey}`,
        { headers: { Authorization: "Bearer case-triage-token" } },
      );
    });

    it("returns null when case triage has no note with the key", async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 404 });

      await expect(client().getWritebackStatus(coRequest)).resolves.toBeNull();
    });

    it("rejects on other HTTP errors", async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 500 });

      await expect(client().getWritebackStatus(coRequest)).rejects.toThrow(
        "HTTP 500",
      );
    });

    it("rejects a status it doesn't recognize", async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            status: "QUEUED",
            updatedAt: "2026-11-20T15:31:12.482915+00:00",
          }),
      });

      await expect(client().getWritebackStatus(coRequest)).rejects.toThrow();
    });

    it("does not send the request when there is no token", async () => {
      await expect(client(null).getWritebackStatus(coRequest)).rejects.toThrow(
        "no access token",
      );
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
