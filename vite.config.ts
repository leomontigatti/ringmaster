import { cloudflare } from "@cloudflare/vite-plugin";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";
import type { Plugin } from "vite-plus";

import { productionBuild } from "./scripts/production-build.ts";
import typeAssertionAllowlist from "./scripts/type-assertion-allowlist.json" with { type: "json" };
import {
  copiedUiFiles,
  copiedUiRules,
  ruleSourceFiles,
  ruleSourceRules,
  sharedRules,
  testFiles,
  testRules,
  uiRules,
  untypedFiles,
  untypedRules,
} from "./scripts/lint-rules.ts";
import { devPort } from "./scripts/worktree-port.ts";

// A worktree's `.env.local` (`scripts/worktree-port.ts`) holds its own PORT. Strict, so
// a port another server holds fails loudly instead of drifting to the next one.
const port = devPort(process.cwd());

// The browser suite's server (`playwright.config.ts`) names its own storage here,
// and reads no `.env`: its variables come from the command that starts it, which
// clears the rest, so a Clerk key in a local `.env` cannot switch the suite off
// the dev sign-in.
const e2eState = process.env.RINGMASTER_E2E_STATE;

const generated = [
  "src/routeTree.gen.ts",
  "src/organization/migrations/**",
  "worker-configuration.d.ts",
];
// Agent skills copied from dependencies (`skills-lock.json`), and Claude Code's links
// to them: theirs, kept as published.
const vendoredSkills = [".agents/skills/**", ".claude/skills/**"];

// Where a network call belongs, for the ban on the global `fetch` below.
const fetchBan =
  "A network call goes through the module that owns its boundary, where tests inject a fetcher. A new external service gets a module of its own, added to this rule's override in vite.config.ts.";

// The organization object's migrations are `.sql` files its generated index
// imports (`src/organization/migrations/migrations.js`): each loads as its text.
const sqlAsText: Plugin = {
  name: "ringmaster:sql-as-text",
  transform(code, id) {
    return id.endsWith(".sql")
      ? { code: `export default ${JSON.stringify(code)};`, map: null }
      : null;
  },
};

// The modules that own a system boundary, the only ones a test mocks. A screen's test has
// no server: its server functions are the network, with the modules they pull in from the
// Worker's runtime, and the page's load and its styles are the browser's.
const boundaryModules = {
  modules: [
    "#/lib/session-change.ts",
    "#/organization/accounts.ts",
    "#/server/account.functions.ts",
    "#/server/sign-in.functions.ts",
    "#/server/staff.functions.ts",
    "#/server/with-organization.ts",
    "#/styles.css?url",
  ],
};

export default defineConfig({
  resolve: { tsconfigPaths: true },
  server: { port, strictPort: true },
  envDir: e2eState === undefined ? undefined : false,
  // No app plugins under Vitest: the Worker and Start only serve and build, and
  // in a test run they warn on every file and keep the process from exiting.
  // The Worker runs in workerd (Miniflare in dev), its `ssr` environment.
  plugins: process.env.VITEST
    ? []
    : [
        productionBuild(),
        sqlAsText,
        // The dev server runs offline: no binding reaches Cloudflare.
        cloudflare({
          viteEnvironment: { name: "ssr" },
          remoteBindings: false,
          persistState: e2eState === undefined ? true : { path: e2eState },
        }),
        tailwindcss(),
        tanstackStart(),
        viteReact(),
      ],

  lint: {
    ignorePatterns: ["dist/**", ".cloudflare/**", ".tanstack/**", ...vendoredSkills, ...generated],
    plugins: ["react", "import", "typescript", "unicorn", "oxc", "promise", "jsx-a11y", "vitest"],
    categories: { correctness: "off" },
    // `tests` holds the testing rules, which the test-code override turns on.
    jsPlugins: [
      "./scripts/oxlint-tests-plugin.mjs",
      "./scripts/oxlint-ui-rules.mjs",
      "./scripts/oxlint-object-plugin.mjs",
      "@nkzw/oxlint-config/quality/index.js",
    ],
    options: { typeAware: true, typeCheck: true, reportUnusedDisableDirectives: "error" },
    rules: {
      ...sharedRules,
      ...uiRules,
      // One look and behaviour for every control, and the test that each has a name
      // sees only UI SDK's parts (src/control-names.test.tsx).
      "react/forbid-elements": [
        "error",
        {
          forbid: ["button", "input", "select", "textarea"].map((element) => ({
            element,
            message: "use the UI SDK component in src/components/ui/",
          })),
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "react",
              importNames: ["useEffect", "useLayoutEffect", "useInsertionEffect", "default"],
              message:
                "An effect hides a transition: put it in an event handler, in derived state, in a loader, or in a named hook in src/hooks (docs/agents/coding-standards.md#react).",
            },
          ],
        },
      ],
      "no-restricted-globals": ["error", { name: "fetch", message: fetchBan }],
      "no-restricted-properties": [
        "error",
        ...["globalThis", "window", "self"].map((object) => ({
          object,
          property: "fetch",
          message: fetchBan,
        })),
      ],
    },
    overrides: [
      {
        // The type assertions the ratchet still allows, and the shared utilities that
        // exist to hold one: `pnpm check:type-assertions` keeps this list and the
        // tree in step (docs/agents/coding-standards.md#type-assertions).
        files: [
          ...Object.keys(typeAssertionAllowlist.sharedUtilities),
          ...Object.keys(typeAssertionAllowlist.files),
        ],
        rules: {
          "typescript/consistent-type-assertions": "off",
        },
      },
      { files: untypedFiles, rules: untypedRules },
      { files: copiedUiFiles, rules: copiedUiRules },
      { files: ruleSourceFiles, rules: ruleSourceRules },
      {
        // The one place the app logs, and the command-line programs, whose output is
        // what they print.
        files: ["src/lib/log.ts", "scripts/**", "tests/e2e/prepare.ts"],
        rules: {
          "no-console": "off",
        },
      },
      {
        // The modules that own a network boundary (none yet), and the operator's scripts.
        files: ["scripts/**"],
        rules: {
          "no-restricted-globals": "off",
          "no-restricted-properties": "off",
        },
      },
      {
        // The shared parts wrap the raw elements, hold their own effects, and are kept as
        // `stack` publishes them.
        files: ["src/components/ui/**"],
        rules: {
          "react/forbid-elements": "off",
          "no-restricted-imports": "off",
          "typescript/consistent-type-assertions": "off",
          "typescript/unbound-method": "off",
          "quality/no-unknown-returns": "off",
          "quality/no-unsafe-dictionary-type": "off",
          "quality/no-known-value-widening": "off",
          "react/set-state-in-effect": "off",
          "react/refs": "off",
          "react/immutability": "off",
          "quality/no-array-filter-map": "off",
          "react-hooks/exhaustive-deps": "off",
        },
      },
      {
        // The one home of an effect: a hook with a name.
        files: ["src/hooks/**"],
        rules: { "no-restricted-imports": "off" },
      },
      {
        // The one place a date is written for a person.
        files: ["src/lib/dates.ts"],
        rules: { "ui/no-raw-date-format": "off" },
      },
      {
        files: testFiles,
        rules: { ...testRules, "tests/mock-only-boundaries": ["error", boundaryModules] },
      },
      {
        // The browser suite loads a page only once it has hydrated.
        files: ["tests/e2e/**"],
        rules: { "tests/no-bare-goto": "error" },
      },
      {
        // The tests' shared support files: the mock rule, and the type rules of source code kept.
        files: ["src/test-support/**"],
        rules: { "tests/mock-only-boundaries": ["error", boundaryModules] },
      },
    ],
  },

  fmt: {
    ignorePatterns: [
      "pnpm-lock.yaml",
      ".cloudflare/**",
      ".claude/worktrees/**",
      ...vendoredSkills,
      ...generated,
    ],
    semi: true,
    trailingComma: "all",
    sortPackageJson: false,
  },

  staged: {
    "*": "vp check --fix",
  },

  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts", "tests/lint/**/*.test.ts"],
          exclude: ["**/*.workers.test.ts", "node_modules/**"],
          environment: "node",
        },
      },
      {
        // The organization object's tests, in the Workers runtime: each test
        // file gets real SQLite storage of its own.
        extends: true,
        plugins: [
          sqlAsText,
          cloudflareTest({
            main: "./src/organization/test-worker.ts",
            // The Worker as cloudflare.config.ts declares it, in its `test` mode (ADR-0010).
            config: true,
            // Offline: no binding reaches Cloudflare.
            remoteBindings: false,
          }),
        ],
        test: {
          name: "workers",
          include: ["src/**/*.workers.test.ts"],
        },
      },
    ],
  },
});
