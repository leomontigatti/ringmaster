# Production infrastructure

What production needs, how to deploy it, and what is still open. Items marked **TBD**
have no value and must not be guessed at.

## Shape

One Cloudflare Worker, `ringmaster` (`cloudflare.config.ts`, [ADR-0010](../adr/0010-the-worker-builds-with-the-vite-plugin-2-and-deploys-with-cf.md)), on Workers Paid, US$5/month
([ADR-0008](../adr/0008-cloudflare-workers-one-object-per-organization.md)). It serves
the app and holds one SQLite-backed Durable Object per organization (`ORGANIZATION`,
class `Organization`), which keeps all of that organization's data and applies its own
migrations when it starts. Staff sign in through Clerk
([ADR-0009](../adr/0009-staff-sign-in-through-clerk.md)); the Worker only verifies
Clerk's session token. There is no server, database or container to run.

Deploys are manual: a person runs them from a checkout of `main`. Pushing to `main`
deploys nothing.

## Status

Not deployed. Still TBD:

- The Cloudflare account that owns production, the domain and the DNS record for the app.
- Whether the data may be stored in the United States, where Cloudflare creates the
  objects today (ADR-0008), and whether the database must be registered with the AAIP
  (Argentina's data protection agency) before real customer data goes in.
- Backups of the objects' storage beyond Cloudflare's own (below).
- Alerting channel and who receives it.

## The Clerk application

One Clerk application per environment, created in Clerk's dashboard:

- **Sign-in**: email and password. No public sign-up: members are created by the app
  (the setup script, then the staff screens).
- **Session token claims** (Configure → Sessions → Customize session token):

  ```json
  {
    "org": "{{user.public_metadata.organizationId}}",
    "roles": "{{user.public_metadata.roles}}"
  }
  ```

  Without `org` every signed-in user is refused. The app writes both fields of the public
  metadata when it creates a member.

- **Passwords** (the password settings in Clerk's dashboard):
  - minimum length 8 (Clerk recommends 15; Clerk's maximum is 72 bytes, so a letter with an accent takes two and an emoji four);
  - reject compromised passwords: on;
  - enforce minimum password strength: off.

  The app's own length check (`src/lib/password-change.ts`) uses the same 8 and 72: change
  them together.

- **Keys**: the publishable key (`pk_…`) and the secret key (`sk_…`), from API keys.

## Worker secrets

Set with `pnpm exec cf workers secrets update <NAME> --worker ringmaster`, which deploys
a new version with it; `pnpm exec cf workers secrets list --worker ringmaster` shows which
are set. Never in `cloudflare.config.ts`, the repository or a `.env` that is committed.
`cloudflare.config.ts` declares the two Clerk keys for a production build, so a deploy
without them fails; `SETUP_SECRET` is not declared there and is set only while a setup is
pending (ADR-0010).

| Secret                  | What it does                                                                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `CLERK_SECRET_KEY`      | Verifies session tokens and calls Clerk's Backend API. Without it a deployed Worker refuses every request (`src/server/caller.ts`). |
| `CLERK_PUBLISHABLE_KEY` | Served to the browser for Clerk's sign-in. Required beside the secret key.                                                          |
| `SETUP_SECRET`          | Lets `pnpm setup:organization` create an organization. Without it `/api/setup` answers 404. Remove it when no setup is pending.     |

`DEV_SIGN_IN` is never set on a deployed Worker: it would let anyone sign in as any
member.

## Deploy

From a clean checkout of the commit to deploy, with `pnpm install` done:

1. **Sign in to Cloudflare**: `pnpm exec cf auth login`, as the account that owns the
   Worker.
2. **Build, check, then deploy that build**:

   ```sh
   sh scripts/test-lock.sh sh -c 'pnpm build &&
     pnpm exec cf deploy --prebuilt --mode production --dry-run &&
     pnpm exec cf deploy --prebuilt --mode production'
   ```

   A `pnpm test:e2e` in the same checkout replaces the build (`.cloudflare/output`). The lock
   keeps one out until the upload ends, and with the mode `cf` refuses a build made for
   another: never leave either out. The build is a step of its own because `cf deploy --mode`
   cannot run `vp build` itself, and `&&` keeps a failed one from uploading an older build. The
   dry run sends nothing.

   The first deploy creates the Worker, the `ORGANIZATION` binding and the object class
   (`exports` in `cloudflare.config.ts`), and prints the Worker's URL. It needs the two Clerk
   keys, which cannot be set on a Worker that does not exist yet: add `--secrets-file <file>` to
   both `cf deploy` commands, a file outside the checkout deleted after, and keep the keys out
   of the shell, whose values would win.

3. **Set `SETUP_SECRET`** (above) when an organization is to be created.
4. **Create the organization** and its first admin:

   ```sh
   SETUP_SECRET=<the value set above> pnpm setup:organization --url https://<worker url> \
     --organization "<name>" --name "<admin name>" --email <admin email> \
     --password <starting password>
   ```

   The admin is created in Clerk and in the organization's member table, and must
   replace the starting password at first sign-in. A second run for the same
   organization changes nothing and says so. Then
   `pnpm exec cf workers secrets delete SETUP_SECRET --worker ringmaster`.

5. **Check it**: sign in at `https://<worker url>/ingresar` as the admin.

A later deploy is steps 2 and 5. A schema change ships with its migration, which each
object applies on its next start; a migration on `main` is never edited.

Rollback: `pnpm exec cf workers versions list --worker ringmaster` shows the versions, and
`pnpm exec cf workers deployments create --worker ringmaster --strategy percentage --versions '[{"version_id":"<older version id>","percentage":100}]'`
serves the older one again. Cloudflare refuses that deployment when a secret changed
since the older version (deleting `SETUP_SECRET` after a setup counts); `--bypass-deployment-checks`
deploys it anyway, and the older version runs with the secrets it was deployed with:
when the older version had `SETUP_SECRET`, it comes back: delete it again after. An object
that already ran a newer migration keeps its schema, so a rollback is only safe when
the migration was additive. Cloudflare refuses a rollback across a class added, deleted or
renamed under `exports` ([rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)),
so such a change goes back only with a new deploy, and a deleted class's data does not come back (ADR-0010).

To remove a deployed copy (a test or measurement deploy):
`pnpm exec cf workers delete ringmaster`. Check in Cloudflare's dashboard that the Worker and its
Durable Object namespace are gone, and delete that copy's Clerk application if it had its own.

## CPU

Workers Paid allows 30 s of CPU per request by default, configurable up to 5 minutes,
and includes 10 million requests and 30 million CPU ms a month; beyond that, US$0.30 per
million requests and US$0.02 per million CPU ms (ADR-0008). Watch a deploy's CPU in the
Worker's metrics on Cloudflare's dashboard (`observability` is on in `cloudflare.config.ts`).

This app's CPU per request has not been measured yet. Measure a signed-in page and a
server-function call on the first deploy: a page over the free plan's 10 ms is why the
Worker is on Paid.

## Backups

Cloudflare keeps a SQLite-backed object's storage with point-in-time recovery for the
last 30 days. Whether that is enough, or the objects also export to storage of our own,
and the restore drill, are **TBD**, as is how long a business's records must be kept,
which is a legal question, not only an operational one. A backup
nobody has restored is a hope, not a backup.

## Logs, errors and alerts

No personal data in logs, error messages or alerts. That covers names, emails, phone
numbers, free text a person typed and anything else identifying. Concretely:

- do not log request or response bodies on the server path;
- thrown error messages name the failure, never the record;
- Workers logs (`observability` in `cloudflare.config.ts`; `pnpm exec cf observability tail --worker ringmaster` streams them) are kept by Cloudflare: treat them
  as containing no personal data by construction, not by filtering.

Staff identities (names, emails, passwords) live in Clerk; only members have accounts,
so nobody else's data is in Clerk.
