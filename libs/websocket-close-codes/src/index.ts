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

/**
 * The close codes WebSocket itself defines, from RFC 6455 section 7.4.1 and
 * IANA's WebSocket close code registry. A connection's close event carries one
 * of these, or a code from LIBRARY_CLOSE_CODES or PRIVATE_CLOSE_CODES.
 */
export const WebSocketCloseCode = {
  // Closed on purpose with nothing wrong; what a clean shutdown sends.
  NormalClosure: 1000,
  // The other side is leaving, e.g. a server shutting down or a browser
  // navigating away from the page.
  GoingAway: 1001,
  // The other side broke the WebSocket protocol.
  ProtocolError: 1002,
  // The other side sent a kind of data it can't accept, e.g. binary to a
  // text-only endpoint.
  UnsupportedData: 1003,
  // Reported locally when a close arrived without any code. Never sent.
  NoStatusReceived: 1005,
  // Reported locally when the connection dropped without a close at all, e.g.
  // a lost network. Never sent.
  AbnormalClosure: 1006,
  // A message's data didn't match its type, e.g. invalid UTF-8 in text.
  InvalidFramePayloadData: 1007,
  // The other side refused a message under its own rules; also used when no
  // more specific code fits.
  PolicyViolation: 1008,
  // A message was too large to process.
  MessageTooBig: 1009,
  // The client needed an extension the server didn't agree to.
  MandatoryExtension: 1010,
  // The server hit an unexpected error.
  InternalError: 1011,
  // The server is restarting; reconnecting should work.
  ServiceRestart: 1012,
  // The server is overloaded; try again later.
  TryAgainLater: 1013,
  // A gateway or proxy got an invalid response from the server behind it.
  BadGateway: 1014,
  // Reported locally when the TLS handshake failed. Never sent.
  TlsHandshake: 1015,
} as const;

export type WebSocketCloseCode =
  (typeof WebSocketCloseCode)[keyof typeof WebSocketCloseCode];

// Registered with IANA for libraries and frameworks to define. Vendors such
// as AssemblyAI use this range for their own close codes.
export const LIBRARY_CLOSE_CODES = { min: 3000, max: 3999 } as const;

// Left to each application to define privately.
export const PRIVATE_CLOSE_CODES = { min: 4000, max: 4999 } as const;
