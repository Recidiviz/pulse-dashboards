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

export const MAX_RECORDING_MIN = 60 * 4;
export const MAX_RECORDING_SEC = MAX_RECORDING_MIN * 60;
export const MAX_RECORDING_MS = MAX_RECORDING_SEC * 1000;
export const AUDIO_LEVEL_INTERVAL_MS = 50;
// Native recording sample rate. iOS can't write AAC files below 44.1kHz.
export const RECORDING_SAMPLE_RATE = 44100;
export const FINALIZE_TIMEOUT_MS = 30 * 1000;

// Live transcription

// AssemblyAI's AAC streaming example uses this model.
export const STREAMING_SPEECH_MODEL = "universal-3-6-pro";
// How long to wait for AssemblyAI to flush the last turn after we ask it to
// end the session.
export const STREAMING_TERMINATE_TIMEOUT_MS = 3000;
// How long to wait for AssemblyAI to begin a session before showing live
// transcription as unavailable.
export const STREAMING_CONNECT_TIMEOUT_MS = 10_000;

// How often native hands live transcription a chunk of raw audio. AssemblyAI
// rejects messages shorter than 50ms or longer than 1000ms.
export const PCM_STREAM_INTERVAL_MS = 100;

// Older turns scroll out of the chat window anyway, so there's no need to
// keep an unbounded list.
export const MAX_TURNS = 50;
