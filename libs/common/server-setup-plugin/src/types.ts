// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import type { FastifyJWTOptions, JWT as BaseJWT } from "@fastify/jwt";
import type { AnyRouter } from "@trpc/server";
import type { FastifyTRPCPluginOptions } from "@trpc/server/adapters/fastify";
import type { Algorithm } from "fast-jwt";
import type { App as FirebaseApp } from "firebase-admin/app";
import type { Auth } from "firebase-admin/auth";

declare module "@fastify/jwt" {
  interface JWT {
    [namespace: string]: BaseJWT; // if we wanted to keep this extensible this to other namespaces
    regular: BaseJWT;
  }
}

declare module "fastify" {
  interface FastifyRequest {
    regularJwtVerify: FastifyRequest["jwtVerify"];
  }

  interface FastifyInstance {
    firebaseAuth: Auth | undefined;
  }
}

type Auth0Config = {
  domain: string;
  /**
   * A single audience, or several. When an array is given, a token is accepted
   * if its `aud` matches ANY entry (fast-jwt's `allowedAud`, via
   * fastify-jwt-jwks). Multiple audiences enable a zero-downtime audience
   * migration: accept both the old and new audience during the transition.
   */
  audience: string | string[];
};

type JwtConfig = {
  key: FastifyJWTOptions["secret"];
  algorithm?: Algorithm;
  expiresIn?: string;
  cookie?: FastifyJWTOptions["cookie"];
};

type FirebaseAuthConfig = {
  app: FirebaseApp;
};

export type BuildServerOptions<TRouter extends AnyRouter> = {
  appRouter: TRouter;
  createContext: NonNullable<
    FastifyTRPCPluginOptions<TRouter>["trpcOptions"]["createContext"]
  >;
  useWSS?: boolean;
  trpcPrefix?: string;
  auth0Options?: Auth0Config;
  jwtOptions?: JwtConfig;
  firebaseAuthOptions?: FirebaseAuthConfig;
  /**
   * Accept queries sent as POST as well as GET, so a client using tRPC's
   * methodOverride can keep query input out of the URL. Off by default.
   */
  allowMethodOverride?: boolean;
  /**
   * Browser origins allowed to call this server cross-origin, in the forms
   * @fastify/cors accepts: exact origins ("https://opportunities.app") or
   * RegExps. A server that omits this answers every origin; see
   * buildCommonServer for what that does and does not expose.
   */
  corsOrigins?: (string | RegExp)[];
};
