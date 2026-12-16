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

import { act, renderHook } from "@testing-library/react-native";

import { useCaseNoteDraft } from "./useCaseNoteDraft";

const mockUpdateNotes = jest.fn();
const mockCancel = jest.fn();
const mockSetData = jest.fn();
const mockInvalidate = jest.fn();
const mockTrack = jest.fn();
const mockShowSnackbar = jest.fn();

jest.mock("~@meetings/app/entities/meeting", () => ({
  useUpdateNotes: () => ({ mutateAsync: mockUpdateNotes }),
}));

jest.mock("~@meetings/app/shared/analytics", () => ({
  useAnalytics: () => ({ track: mockTrack }),
}));

jest.mock("~@meetings/app/shared/ui/Snackbar", () => ({
  useSnackbar: () => ({ showSnackbar: mockShowSnackbar }),
}));

jest.mock("~@meetings/app/shared/api", () => ({
  trpc: {
    useUtils: () => ({
      v1: {
        meeting: {
          getDetails: {
            cancel: mockCancel,
            setData: mockSetData,
            invalidate: mockInvalidate,
          },
        },
      },
    }),
  },
}));

const MEETING_ID = "meeting-1";
const SAVED_NOTE = "Met at the office.";
const EDITED_NOTE = "Met at home.";

function renderDraft() {
  return renderHook(() =>
    useCaseNoteDraft({
      meetingId: MEETING_ID,
      personId: "person-1",
      savedNote: SAVED_NOTE,
    }),
  );
}

async function save(result: ReturnType<typeof renderDraft>["result"]) {
  let ok: boolean | undefined;
  await act(async () => {
    ok = await result.current.save();
  });
  return ok;
}

describe("useCaseNoteDraft", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUpdateNotes.mockResolvedValue(undefined);
    mockCancel.mockResolvedValue(undefined);
  });

  test("saves nothing until asked", () => {
    const { result } = renderDraft();

    act(() => result.current.setDraft(EDITED_NOTE));

    expect(result.current.draft).toBe(EDITED_NOTE);
    expect(result.current.isChanged).toBe(true);
    expect(mockUpdateNotes).not.toHaveBeenCalled();
  });

  test("save writes the note, updates the cache at once and tracks the edit", async () => {
    const { result } = renderDraft();
    act(() => result.current.setDraft(EDITED_NOTE));

    expect(await save(result)).toBe(true);

    expect(mockUpdateNotes).toHaveBeenCalledWith({
      meetingId: MEETING_ID,
      caseNote: EDITED_NOTE,
    });
    const updater = mockSetData.mock.calls[0][1];
    expect(updater({ caseNote: SAVED_NOTE, caseNoteEditedAt: null })).toEqual({
      caseNote: EDITED_NOTE,
      caseNoteEditedAt: expect.any(Date),
    });
    expect(mockTrack).toHaveBeenCalledWith(
      "case_note_edited",
      expect.objectContaining({
        meetingId: MEETING_ID,
        source: "oms_writeback",
      }),
    );
  });

  test("save without changes, or a second time, writes nothing", async () => {
    const { result } = renderDraft();

    expect(await save(result)).toBe(true);
    expect(mockUpdateNotes).not.toHaveBeenCalled();

    act(() => result.current.setDraft(EDITED_NOTE));
    await save(result);
    await save(result);
    expect(mockUpdateNotes).toHaveBeenCalledTimes(1);
  });

  test("a failed save resolves false, keeps the error and refetches", async () => {
    mockUpdateNotes.mockRejectedValue(new Error("Server error"));
    const { result } = renderDraft();
    act(() => result.current.setDraft(EDITED_NOTE));

    expect(await save(result)).toBe(false);

    expect(result.current.hasSaveError).toBe(true);
    expect(mockInvalidate).toHaveBeenCalledWith({ meetingId: MEETING_ID });
    expect(mockTrack).not.toHaveBeenCalled();
  });

  test("saveInBackground writes the note without waiting", async () => {
    const { result } = renderDraft();
    act(() => result.current.setDraft(EDITED_NOTE));

    await act(async () => {
      result.current.saveInBackground();
    });

    expect(mockUpdateNotes).toHaveBeenCalledWith({
      meetingId: MEETING_ID,
      caseNote: EDITED_NOTE,
    });
    expect(mockShowSnackbar).not.toHaveBeenCalled();
  });

  test("a failed background save shows a snackbar, even after unmount", async () => {
    let rejectSave!: (error: Error) => void;
    mockUpdateNotes.mockReturnValue(
      new Promise((_, reject) => {
        rejectSave = reject;
      }),
    );
    const { result, unmount } = renderDraft();
    act(() => result.current.setDraft(EDITED_NOTE));

    await act(async () => {
      result.current.saveInBackground();
    });
    unmount();
    await act(async () => {
      rejectSave(new Error("Server error"));
    });

    expect(mockShowSnackbar).toHaveBeenCalledWith(
      "Couldn't save your changes to the case note.",
    );
    expect(mockInvalidate).toHaveBeenCalledWith({ meetingId: MEETING_ID });
  });

  test("saveInBackground without changes writes nothing", async () => {
    const { result } = renderDraft();

    await act(async () => {
      result.current.saveInBackground();
    });

    expect(mockUpdateNotes).not.toHaveBeenCalled();
  });

  test("saveInBackground during a save writes nothing more", async () => {
    let resolveSave!: () => void;
    mockUpdateNotes.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveSave = resolve;
      }),
    );
    const { result } = renderDraft();
    act(() => result.current.setDraft(EDITED_NOTE));

    let savePromise!: Promise<boolean>;
    await act(async () => {
      savePromise = result.current.save();
    });
    await act(async () => {
      result.current.saveInBackground();
    });
    await act(async () => {
      resolveSave();
      await savePromise;
    });

    expect(mockUpdateNotes).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledTimes(1);
  });
});
