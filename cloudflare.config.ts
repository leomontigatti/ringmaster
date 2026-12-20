import { bindings, defineConfig, exports } from "cf/config";

/**
 * Clerk's keys, which a deployed Worker cannot run without: with no secret key it
 * refuses every request (`authMode` in src/server/caller.ts), and the sign-in page
 * needs the publishable key beside it. A declared secret is required, so a deploy
 * that lacks one fails (docs/operations/infrastructure.md § Secrets). Locally both
 * stay optional: without them the dev sign-in serves.
 */
const required = {
  CLERK_SECRET_KEY: bindings.secret(),
  CLERK_PUBLISHABLE_KEY: bindings.secret(),
};

/**
 * What only a local mode passes to the Worker, from `.env`, `.dev.vars` or the
 * shell, since locally a name reaches the Worker only when declared. A production
 * build declares none of them, so it can never carry the dev sign-in.
 */
const localOnly = {
  // Lets `pnpm setup:organization` create an organization; without it the setup
  // endpoint answers 404. On the deployed Worker it is set only while setting up.
  SETUP_SECRET: bindings.secret(),
  // "true" serves the dev sign-in from a build, for the browser suite.
  DEV_SIGN_IN: bindings.secret(),
};

/** Every name a local mode reads from the environment: the browser suite clears them. */
export const localSecretNames = [...Object.keys(required), ...Object.keys(localOnly)];

/** The dev server, and the browser suite's build (`--mode e2e`). */
const localModes = new Set(["development", "e2e"]);

// The Worker `ringmaster`: its build, its deploy (`pnpm exec cf deploy`) and the
// Workers tests all read this file (ADR-0010). A tool that names no mode gets the
// deployed shape.
export default defineConfig(({ mode }) => {
  const local = mode !== undefined && localModes.has(mode);
  // The Workers tests (the `test` mode) declare no secret, so nothing in a
  // developer's `.env` reaches them.
  const secrets = mode === "test" ? {} : { ...required, ...(local ? localOnly : null) };
  return {
    worker: {
      name: "ringmaster",
      compatibilityDate: "2026-10-20",
      compatibilityFlags: ["nodejs_compat"],
      // A custom entry, so the Durable Object class is exported beside Start's handler.
      entrypoint: "./src/server.ts",
      observability: { enabled: true },
      // One SQLite-backed object per organization, holding all its data (ADR-0008).
      exports: {
        Organization: exports.durableObject({ storage: "sqlite" }),
      },
      env: {
        ORGANIZATION: bindings.durableObject({ worker: "ringmaster", exportName: "Organization" }),
        ...secrets,
      },
    },
  };
});
