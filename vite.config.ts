import { cloudflare } from "@cloudflare/vite-plugin";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";
import type { Plugin } from "vite-plus";

import typeAssertionAllowlist from "./scripts/type-assertion-allowlist.json" with { type: "json" };
import { sharedRules } from "./scripts/lint-rules.ts";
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
    // The style guide's mechanical rules: `@shadcn/lint`, and `ui` for what it
    // does not cover. It reads the components and the theme from components.json.
    // `tests` holds the testing rules, which the test-code override turns on.
    jsPlugins: [
      "@shadcn/lint",
      "./scripts/oxlint-ui-plugin.mjs",
      "./scripts/oxlint-tests-plugin.mjs",
      "./scripts/oxlint-object-plugin.mjs",
      "@nkzw/oxlint-config/quality/index.js",
    ],
    settings: {
      shadcn: {
        note: "A colour, radius or state comes from a token or a variant; className is for layout (docs/agents/style-guide.md). A new token or variant is a product decision: ask before adding one.",
      },
    },
    options: { typeAware: true, typeCheck: true, reportUnusedDisableDirectives: "error" },
    rules: {
      ...sharedRules,
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout"],
          // A card's content lays out its children; its padding stays the card's.
          contracts: [{ pattern: "^CardContent$", allow: ["layout", "gap-*"] }],
        },
      ],
      "shadcn/no-raw-colors": "error",
      "shadcn/no-arbitrary-values": "error",
      "shadcn/no-unknown-classes": "error",
      "shadcn/no-inline-styles": "error",
      "shadcn/require-static-classes": "error",
      "ui/alert-structure": "error",
      "ui/create-names-thing": "error",
      "ui/no-bare-label": "error",
      "ui/no-menu-item-icon": "error",
      "ui/no-raw-date-format": "error",
      "ui/no-raw-empty": "error",
      "ui/no-raw-form": "error",
      "ui/no-raw-form-element": "error",
      "ui/no-raw-page-title": "error",
      "ui/no-raw-table": "error",
      "ui/no-status-column": "error",
      "ui/no-uncontrolled-input": "error",
      "ui/require-no-validate": "error",
      "ui/require-post-method": "error",
      "ui/use-archived-badge": "error",
      "ui/use-option-select": "error",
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
      "typescript/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "typescript/no-floating-promises": ["error", { checkThenables: true }],
      "typescript/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
      // TanStack Router's redirect and not-found are thrown, as its loaders expect.
      "typescript/only-throw-error": [
        "error",
        {
          allow: [
            {
              from: "package",
              package: "@tanstack/router-core",
              name: ["Redirect", "NotFoundError"],
            },
          ],
        },
      ],
      "typescript/switch-exhaustiveness-check": [
        "error",
        { allowDefaultCaseForExhaustiveSwitch: true, considerDefaultExhaustiveForUnions: false },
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
      {
        // JavaScript declares no types, so the type-aware checks read each value as `any`.
        files: ["**/*.{js,jsx,mjs,cjs}"],
        rules: {
          "typescript/no-unsafe-argument": "off",
          "typescript/no-unsafe-assignment": "off",
          "typescript/no-unsafe-call": "off",
          "typescript/no-unsafe-member-access": "off",
          "typescript/no-unsafe-return": "off",
        },
      },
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
        // The components own their look, so they style themselves (base-nova
        // writes arbitrary values) and wrap the raw elements.
        files: ["src/components/ui/**"],
        rules: {
          "shadcn/no-restyle": "off",
          "shadcn/no-arbitrary-values": "off",
          "shadcn/require-static-classes": "off",
          "ui/no-bare-label": "off",
          "ui/no-raw-date-format": "off",
          "ui/no-raw-form-element": "off",
          "ui/no-raw-table": "off",
        },
      },
      {
        // The two places a form is drawn, a page's and a dialog's, and the pages
        // that are only their form, with no list to return to.
        files: [
          "src/components/form-page.tsx",
          "src/components/form-dialog.tsx",
          "src/routes/ingresar.tsx",
          "src/routes/_app/cambiar-contrasena.tsx",
          "**/*.test.tsx",
        ],
        rules: {
          "ui/no-raw-form": "off",
          "ui/no-uncontrolled-input": "off",
        },
      },
      {
        // The one home of an effect: a hook with a name. shadcn's own components keep theirs.
        files: ["src/hooks/**", "src/components/ui/**"],
        rules: {
          "no-restricted-imports": "off",
        },
      },
      {
        // The select every form uses, which passes a default value through for
        // the forms above that the browser submits.
        files: ["src/components/option-select.tsx"],
        rules: {
          "ui/no-uncontrolled-input": "off",
        },
      },
      {
        // The one place a date is written for a person.
        files: ["src/lib/dates.ts"],
        rules: {
          "ui/no-raw-date-format": "off",
        },
      },
      {
        // The one place a choice from a list is drawn, and the form kit's marked one.
        files: ["src/components/option-select.tsx", "src/components/app-form.tsx"],
        rules: {
          "ui/use-option-select": "off",
        },
      },
      {
        // The one place an empty state is drawn.
        files: ["src/components/empty-state.tsx"],
        rules: {
          "ui/no-raw-empty": "off",
        },
      },
      {
        // The one place a table is drawn.
        files: ["src/components/data-table.tsx"],
        rules: {
          "ui/no-raw-table": "off",
        },
      },
      {
        // The one place a page's title is written.
        files: ["src/components/page-header.tsx"],
        rules: {
          "ui/no-raw-page-title": "off",
        },
      },
      {
        // Test code: the tests, their support files and the browser suite.
        files: ["**/*.test.{ts,tsx}", "**/*.test-support.ts", "tests/e2e/**"],
        rules: {
          "tests/no-sleep-poll": "error",
          // Matchers such as `expect.any` are typed `any`.
          "typescript/no-unsafe-argument": "off",
          "typescript/no-unsafe-assignment": "off",
          "typescript/no-unsafe-member-access": "off",
          "typescript/no-non-null-assertion": "off",
        },
      },
      {
        // Tests render whatever they need.
        files: ["**/*.test.tsx"],
        rules: {
          "shadcn/no-restyle": "off",
          "ui/no-raw-form-element": "off",
        },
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
