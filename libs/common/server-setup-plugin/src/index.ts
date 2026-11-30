// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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

import cors from "@fastify/cors";
import fastifyJwt from "@fastify/jwt";
import ws from "@fastify/websocket";
import { setupFastifyErrorHandler } from "@sentry/node";
import { AnyRouter } from "@trpc/server";
import {
  fastifyTRPCPlugin,
  FastifyTRPCPluginOptions,
} from "@trpc/server/adapters/fastify";
import Fastify from "fastify";
import fastifyAuth0Verify from "fastify-auth0-verify";
import firebaseAdmin from "firebase-admin";
import { has } from "lodash-es";

import { ENV_TO_LOGGER } from "~server-setup-plugin/logger";
import type { BuildServerOptions } from "~server-setup-plugin/types";

export { createLogger, ENV_TO_LOGGER } from "~server-setup-plugin/logger";

/**
 * Returns a Fastify server with tRPC, Sentry, and the auth middleware of your choice set up (Auth0, Firebase or JWT)
 *
 * In order for Sentry integration to work, you must initialize Sentry before starting the server.
 */
export function buildCommonServer<TRouter extends AnyRouter>(
  options: BuildServerOptions<TRouter>,
) {
  const {
    appRouter,
    createContext,
    useWSS = false,
    trpcPrefix = "",
    allowMethodOverride,
  } = options;

  const env = process.env["NODE_ENV"] || "development";
  let logger;
  if (has(ENV_TO_LOGGER, env)) {
    logger = ENV_TO_LOGGER[env as keyof typeof ENV_TO_LOGGER];
  } else {
    logger = true;
  }
  const server = Fastify({
    logger: logger,
    routerOptions: {
      // tRPC batches join procedure names into a single route param, which
      // exceeds Fastify's default limit of 100 characters and 404s.
      // See https://trpc.io/docs/server/adapters/fastify#create-fastify-server
      maxParamLength: 5000,
    },
  });

  setupFastifyErrorHandler(server, {
    shouldHandleError(error, request, reply) {
      // Sentry stopped logging 4xx errors by default in v9.9. We want to log them
      return reply.statusCode >= 400 || reply.statusCode < 300;
    },
  });

  if (useWSS) {
    server.register(ws);
  }

  server.register(fastifyTRPCPlugin, {
    prefix: trpcPrefix,
    useWSS,
    // Enable heartbeat messages to keep connection open (disabled by default)
    keepAlive: {
      enabled: true,
      // server ping message interval in milliseconds
      pingMs: 30000,
      // connection is terminated if pong message is not received in this many milliseconds
      pongWaitMs: 5000,
    },
    trpcOptions: {
      router: appRouter,
      createContext: createContext,
      allowMethodOverride,
      onError({ path, error }) {
        console.error(`Error in tRPC handler on path '${path}':`, error);
      },
    } satisfies FastifyTRPCPluginOptions<typeof appRouter>["trpcOptions"],
  });

  if (options.auth0Options) {
    server.register(fastifyAuth0Verify, {
      domain: options.auth0Options.domain,
      audience: options.auth0Options.audience,
    });
  }

  if (options.jwtOptions) {
    const {
      key,
      algorithm = "HS256",
      expiresIn = "5h",
      cookie,
    } = options.jwtOptions;
    server.register(fastifyJwt, {
      secret: key,
      sign: { algorithm, expiresIn },
      cookie,
      verify: { algorithms: [algorithm] },
      // Create a namespace so that the verification function doesn't collide with the Auth0 one
      namespace: "regular",
    });
  }

  if (options.firebaseAuthOptions) {
    server.decorate(
      "firebaseAuth",
      firebaseAdmin.auth(options.firebaseAuthOptions.app),
    );
  }

  // Browsers ignore Access-Control-Allow-Credentials when the allowed origin
  // is the wildcard, so the fallback never lets another site read a
  // credentialed response; it exists for servers that have not yet listed
  // the origins that call them. Scanners flag the wildcard regardless.
  if (!options.corsOrigins) {
    server.log.warn(
      "corsOrigins not set; answering cross-origin requests from any origin",
    );
  }
  server.register(cors, {
    origin: options.corsOrigins ?? "*",
    methods: ["POST", "GET", "OPTIONS", "PUT"],
    credentials: true,
  });

  // These servers only return JSON, so a browser that lands on an API URL
  // directly must render nothing and request nothing from it.
  server.addHook("onSend", (_request, reply, _payload, done) => {
    reply.header(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    reply.header(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'",
    );
    done();
  });

  return server;
}

export * from "~server-setup-plugin/startServer";
export * from "~server-setup-plugin/trpc";
export * from "~server-setup-plugin/types";
