# ADR-0010: The Worker builds with the Vite plugin 2 and deploys with `cf`

**Status**: accepted

Date: 2026-12-20. Follows mirana's ADR-0021 (leomontigatti/mirana#662), so every repo on
the account configures and deploys its Worker the same way (#4).

`@cloudflare/vite-plugin` 2.x no longer reads `wrangler.jsonc`: it takes its Worker from
`cloudflare.config.ts` and writes a Build Output to `.cloudflare/output`, which Wrangler
cannot deploy and `cf deploy` can. So `cloudflare.config.ts` is the one Worker
configuration, and the repo's own `cf` (Cloudflare's CLI, pinned in `devDependencies` and
run as `pnpm exec cf`) does everything it describes: deploys, Worker secrets, versions and
rollbacks, logs and runtime types. Wrangler and `wrangler.jsonc` leave the repo, and the
Workers tests read the same file (`cloudflareTest({ config: true })`).

| Step                      | Before (Wrangler)               | After (`pnpm exec cf`)                                                                        |
| ------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------- |
| Sign in                   | `wrangler login`                | `cf auth login`                                                                               |
| Deploy                    | `pnpm build`, `wrangler deploy` | `cf deploy` (builds, then uploads and deploys a version)                                      |
| Secrets                   | `wrangler secret put\|delete`   | `cf workers secrets update\|delete\|list`                                                     |
| Rollback                  | `wrangler rollback`             | `cf workers versions list`, then `cf workers deployments create` at 100% of the older version |
| Logs                      | `wrangler tail`                 | `cf observability tail`                                                                       |
| Runtime types             | `wrangler types`                | `cf workers types`, its runtime part kept (`pnpm types:generate`)                             |
| The built Worker, locally | `wrangler dev --local`          | `vp preview` of a build in a local mode                                                       |

## Durable Objects are declared, not migrated

`cf` has no tagged `migrations` list. `cloudflare.config.ts` declares each class that lives
today under `exports`, `Organization` with SQLite storage, and `cf deploy` makes the account
match. The Worker had never been deployed when this landed, so no live namespace had to
carry over. A class created, deleted or renamed goes out with `cf deploy`, and no rollback
undoes it: that is a one-way door in review.

## Secrets are declared by mode

A secret declared with `bindings.secret()` is required: a deploy without it fails. And
locally, a name reaches the Worker only when declared, from `.env`, `.dev.vars` or the
shell. So `cloudflare.config.ts` declares by mode:

- **`production`** (the build `cf deploy` uploads) and any tool that names no mode:
  `CLERK_SECRET_KEY` and `CLERK_PUBLISHABLE_KEY`, without which a deployed Worker refuses
  every request. `SETUP_SECRET` is set on the Worker only while an organization is being
  set up, so it is not declared; a secret set on the Worker stays across deploys either way.
- **`development`** and **`e2e`**: those two, `SETUP_SECRET`, and `DEV_SIGN_IN`. A
  production build cannot carry the dev sign-in, since nothing declares it there. All of
  them are optional locally: the dev server warns about the missing ones and serves.
- **`test`**: none, so nothing in a developer's `.env` reaches the Workers tests.

Values are set with `cf workers secrets update`, never in the repository. The Worker's
first deploy is the exception: no secret can be set on a Worker that does not exist, so it
passes the two Clerk keys with `cf deploy --secrets-file`, from a file outside the checkout
deleted after. The browser suite builds in the `e2e` mode for this, and serves that build
with `vp preview` (`playwright.config.ts`).

## The app keeps its own `Env`

`cf workers types` writes the runtime types with an `Env` inferred from the bindings, which
contradicts the hand-written `WorkerEnv` (`src/server/caller.ts`): its Durable Object
binding comes out untyped and every declared secret required. So `pnpm types:generate`
keeps only the runtime part, committed as `worker-configuration.d.ts`, and the plugin's own
generation is not read (`tsconfig.json` leaves `.cloudflare` out).

## Considered options

- **Stay on the Vite plugin 1.x and Wrangler.** 1.x is a dead end: every release since
  2.0 is 2.x, and ringmaster would be the one repo on the account deploying another way.
- **`cf migrate`.** It writes a config from `wrangler.jsonc`, but got mirana's entrypoint
  and compatibility date wrong; the config is written by hand from the `cf/config` types.

Governs: `cloudflare.config.ts`, `scripts/worker-types.ts`, `cloudflareTest`, `localSecretNames`
