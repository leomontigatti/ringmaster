import process from "node:process";

import { defineConfig, devices } from "@playwright/test";

import { localSecretNames } from "./cloudflare.config.ts";
import { e2e } from "./tests/e2e/environment.ts";

// The browser suite (tests/e2e/README.md). `pnpm test:e2e` builds in the `e2e`
// mode, clears the suite's object storage (`tests/e2e/prepare.ts`), then runs
// this: the built Worker served by `vp preview` with the dev sign-in, Chromium
// only. The `setup` project signs each role in once; every spec starts signed
// in from the state it saved.

const ci = Boolean(process.env.CI);

/** `env` with every name the `e2e` build reads unset, before the server sets its own. */
const withoutLocalSecrets = ["env", ...localSecretNames.map((name) => `-u ${name}`)].join(" ");

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results/e2e",
  forbidOnly: ci,
  // No retries: a spec that passes on its second try is a flake to fix, and
  // the job is meant to become required only after weeks without one.
  retries: 0,
  workers: ci ? 2 : undefined,
  reporter: ci ? [["github"], ["list"]] : "list",
  use: {
    baseURL: e2e.origin,
    viewport: { width: 1440, height: 900 },
    locale: "es-AR",
    timezoneId: "America/Argentina/Buenos_Aires",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "chromium",
      testMatch: /\.spec\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    // The `e2e` build declares the local names (cloudflare.config.ts). The server
    // clears them from its environment and sets its own, and `RINGMASTER_E2E_STATE`
    // keeps it off any `.env` (vite.config.ts), so a Clerk key in the shell or a
    // local file cannot switch the suite off the dev sign-in.
    command: [
      withoutLocalSecrets,
      `RINGMASTER_E2E_STATE=${e2e.stateDirectory}`,
      "DEV_SIGN_IN=true",
      `pnpm exec vp preview --port ${e2e.port} --strictPort`,
    ].join(" "),
    url: `${e2e.origin}/ingresar`,
    reuseExistingServer: false,
    stdout: "pipe",
  },
});
