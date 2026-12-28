# Scripts

Every script in `package.json`, one line each. ⚠️ marks a script that writes data
or deletes or rewrites files. The script names are a contract: CI and the git hook
call them by name, so renaming one means editing those too.

Scripts that call `scripts/*.ts` run under `tsx`.

## Development

- `dev`: `scripts/worktree-port.ts` (writes this worktree's own port to `.env.local` on
  first use; nothing in the main checkout), then `vp dev`, the dev server on `PORT`
  (default 3000): the Worker and the organization objects in Miniflare, with the dev
  sign-in when no Clerk key is set. Strict port: if the port is taken, it fails rather
  than moving.
- `dev:url`: prints this checkout's dev URL, `http://localhost:<PORT>`, the port `pnpm dev`
  serves on (`scripts/worktree-port.ts --print`, writing it to `.env.local` first when
  none is written yet).
- `dev:start`: starts `pnpm dev` detached, or finds the one already serving this worktree, and
  prints its URL once it answers.
- `dev:stop`: stops the dev server this worktree runs, by port and working directory.
  It does not touch other worktrees' servers, and exits 1 if the port is held from
  outside this worktree.
- `routes:generate` ⚠️ rewrites `src/routeTree.gen.ts` from the route files. Generated,
  so only ever regenerate it, never edit it.
- `types:generate` ⚠️ rewrites `worker-configuration.d.ts`, the Workers runtime types for
  `cloudflare.config.ts`'s compatibility date and flags and the installed workerd
  (`scripts/worker-types.ts`, over `cf workers types`). It leaves out the `Env` that `cf`
  infers from the bindings: `Cloudflare.Env` is hand-written in `src/worker-env.d.ts`.
  Committed and generated, so rerun it after changing the compatibility date or flags or
  bumping `cf` or `@cloudflare/vite-plugin`, never edit it.

## Build and checks

- `build`: `vp build`, in the `production` mode. Writes the Build Output, the Worker, its
  assets and its configuration, to `.cloudflare/output`, which `cf deploy` uploads
  ([infrastructure.md](./infrastructure.md#deploy)).
- `check`: `vp check`: format check, lint and typecheck. This is what CI runs.
- `check:stack`: fails when a shared version or file differs from the release of
  [stack](https://github.com/leomontigatti/stack) the workflows pin, or an exception in `stack.json`
  no longer excepts anything. CI runs it.
- `stack:sync` ⚠️ rewrites those versions and files; `--to <release>` moves the pin too. Then
  `pnpm install`.
- `check:migrations`: fails when a staged migration that is on `origin/main` changed, or the journal
  does anything but append. The pre-commit hook and CI run it.
- `check:test-edits`: fails when the branch deletes or weakens a test that is on `main`
  ([coding-standards.md](../agents/coding-standards.md#tests-on-main)). CI runs it in its own
  workflow.
- `check:worker-types`: generates the runtime types again and fails when
  `worker-configuration.d.ts` differs from them by a byte: stale against
  `cloudflare.config.ts` or the installed workerd, or edited by hand. `types:generate`
  fixes it. CI runs it.
- `check:fix` ⚠️ `vp check --fix`: rewrites files in place to fix what it can.
- `typecheck`: `vp check --no-fmt --no-lint`. Typecheck only; the pre-commit hook runs it.
- `lint`: `vp lint`, Oxlint with the type-aware rules configured in `vite.config.ts`.
- `format`: `vp fmt`. Rewrites files in place.
- `format:check`: `vp fmt --check`. Reports, changes nothing.
- `check:dependency-audit`: fails on high and critical advisories this branch
  introduces, against `origin/main`. CI runs it.
- `check:fallow`: `fallow audit` gated on what this branch adds against `origin/main`
  ([fallow.md](../agents/fallow.md)). The agent `Stop` hook, the pre-commit hook and CI run it.
- `check:dupes`: `fallow dupes --quiet`, failing when duplicated lines pass
  `duplicates.threshold` (3%) of the whole codebase ([fallow.md](../agents/fallow.md)).
  The agent `Stop` hook, the pre-commit hook and CI run it.
- `check:pr-title`: the conventional-commit prefix and English subject rule, over the
  `PR_TITLE` environment variable. CI runs it on PR events.
- `check:labels`: fails when a workflow, a script or a doc under `docs/agents/` names
  a label outside the shared set and the project's extras, as
  `python3 -I ~/.agents/workflow/labels/sync.py --names` prints them (`AGENT_WORKFLOW_DIR`
  points it at another checkout, as CI does). It reads a label in a `gh` `--label`
  flag (in a doc, inside code only), a workflow condition, a jq `==` and any
  `priority:` or `source:` name; a bare `bug` or `question` is prose to it. CI
  runs it.
- `check:comment-language`: fails on Spanish prose in comments, test names, thrown
  `Error` messages, shell stderr, `#` and SQL `--` comments, and markdown, over the whole tree.
  Spanish marked as data (double-quoted in code, backticked in markdown) passes;
  `docs/adr/` is exempt. CI runs it.
- `check:file-tokens`: fails on a tracked `.ts`/`.tsx` file under `src/` above
  5,500 estimated tokens (bytes / 4), with tests and generated files exempt, and on
  `AGENTS.md`, `GLOSSARY.md` or a `docs/agents/*.md` above 20,000 bytes or its allowance.
  `scripts/checks.json` holds what this and the other shared checks leave out. CI runs it.
- `check:type-assertions`: the ratchet on type assertions. Fails when a file's count
  differs from its entry in `scripts/type-assertion-allowlist.json`, when an entry is
  new or higher than on `origin/main`, when the lint override does not name exactly
  the listed files, and on a disable comment for the rule; it fails closed when it
  cannot read `origin/main`'s list or parse a file. `--write` rewrites the list from
  the tree, to lower an entry, and refuses a file it cannot parse. CI runs it.

## Tests

- `test`: `test:unit` then `test:workers`.
- `test:unit`, `test:workers`, `build` and `test:e2e` run under `scripts/test-lock.sh`, one
  machine-wide lock, so runs from several sessions queue, and each waits for free memory
  ([validation.md](../agents/validation.md#before-committing)).
- `test:unit`: `vp test --run --project unit`, the `*.test.ts(x)` files.
- `test:workers`: `vp test --run --project workers`, the `*.workers.test.ts` files in the
  Workers runtime (Cloudflare's Vitest plugin): the organization object's methods on real
  SQLite storage, and the request-to-caller step. No service or account needed.
- `test:e2e` ⚠️ installs the pinned Playwright's headless Chromium when it is missing, then
  runs `test:e2e:run` under that lock, held once over all of it: `vp build --mode e2e`, then
  `tests/e2e/prepare.ts`, which deletes the suite's own object storage
  (`.cloudflare/e2e-state`), then `playwright test`: the browser suite
  against the built Worker, served by `vp preview` with the dev sign-in on `PORT` plus 10000.
  The build seeds the dev organization on its first sign-in page. Arguments go to
  Playwright, so `pnpm test:e2e tests/e2e/<spec>` runs one spec. It never touches the dev
  data. CI runs it in the `e2e` job ([tests/e2e/README.md](../../tests/e2e/README.md)).

## The organization's data

- `organization:generate` runs `drizzle-kit generate` with `drizzle.organization.config.ts`:
  diffs `src/organization/schema.ts`, the organization object's SQLite schema, against its
  snapshot and writes the migration and `migrations.js` index under
  `src/organization/migrations`, which the object applies on start. Offline. Commit what it
  writes, and never edit a migration that is already on `main`.
- `setup:organization` ⚠️ runs `scripts/setup-organization.ts`: creates an organization
  and its first admin, with `--url <worker url> --organization "<name>" --name "<admin name>"
  --email <email> --password <starting password>`, and `SETUP_SECRET` in the environment,
  the Worker's secret of that name. It posts to the Worker's `/api/setup`, and the
  organization's object creates the admin in Clerk and in its member table. There is no
  public sign-up, so this is how a business comes to exist. A second run for the same
  organization name changes nothing and says so. The admin must replace the starting
  password at first sign-in. Dev needs none of it: the dev sign-in seeds its own
  organization.

## Lifecycle

- `prepare`: `vp config --no-agent || true`. Runs on every `pnpm install`. Installs the
  Vite+ git hook dispatcher into `.git`. Skip it with `VP_GIT_HOOKS=0`, or turn hooks off
  for a clone with `vp hooks disable` (`docs/operations/local-development.md`).
