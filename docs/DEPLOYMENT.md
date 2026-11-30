# Deployment

CashBook runs entirely in your own Cloudflare account: a Pages project (static app plus the `/api` Functions) and
one D1 database. The free plan is enough for personal and family use; check Cloudflare's current free-tier limits
for Functions requests and D1 reads/writes if you expect many users.

## One command

```bash
npm install
npx wrangler login        # once; opens a browser
npm run setup             # add -- --name my-ledger to choose the project name
```

`npm run setup` is idempotent. It:

1. Verifies you are logged in to Cloudflare.
2. Creates (or reuses) the D1 database and writes its id into `wrangler.toml`.
3. Applies `migrations/*.sql` to the remote database.
4. Creates (or reuses) the Pages project and deploys the built app.
5. Stores the sign-up policy as a Pages secret and redeploys so it takes effect.

Sign-up policy flags: default invite-only (prints an invite code), `--app-invites` (no static code; only invites
created in the app), `--open-signup`, or `--close-signup` (also revokes in-app invites). Set
`INVITE_CODE=<value>` in the environment to keep a specific code instead of generating a new one.

Then open the printed URL, go to Settings, create your account, and add the app to your home screen.

## Manual steps (what the script does)

```bash
npx wrangler d1 create cashbook                        # copy database_id into wrangler.toml
npx wrangler d1 migrations apply cashbook --remote
npx wrangler pages project create cashbook --production-branch=main
npm run build
npx wrangler pages deploy dist --project-name=cashbook --branch=main
echo "<invite-code>" | npx wrangler pages secret put INVITE_CODE --project-name=cashbook
npx wrangler pages deploy dist --project-name=cashbook --branch=main   # secrets apply to new deployments
```

## Updating to a new version

```bash
git pull
npm install
npm run setup -- --name <your-project>
```

To keep current invite codes and the sign-up policy exactly as they are, add `--keep-signup`. Without a policy
flag, setup creates a new static code and the old one stops working.

Your data is not touched by an update: migrations add to the database. To keep a copy first, export it to a file
outside the repository (it contains everyone's ledgers):

```bash
npx wrangler d1 export <your-database> --remote --output ~/cashbook-backup.sql
```

New migrations are applied automatically and in order. Migrations only move forward and are written to be
compatible with the previous app version, so a user who still has the old app open keeps working until the
service worker updates them.

## Managing users

```bash
npm run admin -- list-users
npm run admin -- reset-password someone@example.com
npm run admin -- revoke-sessions someone@example.com
npm run admin -- delete-user someone@example.com --yes
npm run admin -- setup-admin                         # admin password and authenticator key
npm run admin -- setup-admin --yes                   # replace them
npm run admin -- disable-admin --yes
```

There is no email service, so password resets are done by the owner with `reset-password`, which prints a
temporary password and signs the user out everywhere.

Change who can register: create and revoke invites at `<app URL>/admin`. From the
command line, `npm run setup -- --close-signup` stops all registration, and re-running default setup with a new
`INVITE_CODE` rotates the static code. Existing accounts are unaffected.

## Backups

- Export: `npx wrangler d1 export <database-name> --remote --output backup.sql`
- D1 Time Travel can restore the database to an earlier point in time (retention depends on your plan).
- Every device also holds a full copy of its user's data in IndexedDB. Users can export each book to CSV or PDF
  from the app.

## Custom domain

Cloudflare dashboard > Workers & Pages > your project > Custom domains. HTTPS is automatic. If you change the
domain, users sign in again on the new origin (browser storage is per origin).

## Extra protection

For a private family instance, put the Pages project behind Cloudflare Access (Zero Trust) in addition to the
app's own accounts. Keep `/api` reachable for signed-in clients.

## Removing everything

Delete the Pages project and the D1 database from the Cloudflare dashboard (or `wrangler pages project delete`
and `wrangler d1 delete`). Nothing else is created.
