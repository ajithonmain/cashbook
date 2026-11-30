#!/usr/bin/env node
// Owner-only maintenance for a deployed CashBook. Runs SQL against your remote D1 database
// through wrangler, so it needs the same `wrangler login` as `npm run setup`.
//
//   npm run admin -- list-users
//   npm run admin -- reset-password <email>        prints a new temporary password
//   npm run admin -- revoke-sessions <email>       signs the user out everywhere
//   npm run admin -- delete-user <email>           removes the user and all their data
//   npm run admin -- setup-admin                   creates the admin password and authenticator key
//   npm run admin -- setup-admin --yes             replaces them (lost phone or password)
//   npm run admin -- disable-admin --yes           turns the admin screen off
//   add --local to act on the local development database instead

import { pbkdf2Sync, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const local = args.includes("--local");
const [command, emailArg] = args.filter((a) => !a.startsWith("--"));

const dbName = readFileSync("wrangler.toml", "utf8").match(/database_name = "([^"]+)"/)?.[1];
if (!dbName) {
  console.error("Could not read database_name from wrangler.toml");
  process.exit(1);
}

function sql(statement, json = false) {
  const res = spawnSync(
    "npx",
    ["--no-install", "wrangler", "d1", "execute", dbName, local ? "--local" : "--remote", "--command", statement, ...(json ? ["--json"] : [])],
    { encoding: "utf8" }
  );
  if (res.status !== 0) {
    if (/no such table: admin_/.test(`${res.stdout}${res.stderr}`)) {
      console.error(`The database is not up to date. Run: npx wrangler d1 migrations apply ${dbName} ${local ? "--local" : "--remote"}`);
      process.exit(1);
    }
    console.error(res.stdout, res.stderr);
    process.exit(1);
  }
  return res.stdout;
}

const quote = (s) => `'${String(s).replace(/'/g, "''")}'`;
const normalize = (e) => String(e ?? "").trim().toLowerCase();

// Same format as server/lib/crypto.ts: pbkdf2-sha256$<iterations>$<salt b64>$<hash b64>
function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = pbkdf2Sync(password, salt, 100_000, 32, "sha256");
  return `pbkdf2-sha256$100000$${salt.toString("base64")}$${hash.toString("base64")}`;
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32(bytes) {
  const bits = Array.from(bytes, (b) => b.toString(2).padStart(8, "0")).join("");
  return bits.match(/.{1,5}/g).map((chunk) => BASE32[parseInt(chunk.padEnd(5, "0"), 2)]).join("");
}

// 20 characters of 5 random bits each. 256 divides evenly by 32, so no character is favored.
function adminPassword() {
  const chars = Array.from(randomBytes(20), (b) => BASE32[b % 32]).join("");
  return chars.match(/.{5}/g).join("-");
}

function adminConfigured() {
  const out = JSON.parse(sql("SELECT COUNT(*) AS n FROM admin_credential", true));
  return out[0]?.results?.[0]?.n > 0;
}

function requireEmail() {
  const email = normalize(emailArg);
  if (!email.includes("@")) {
    console.error(`Usage: npm run admin -- ${command} <email>`);
    process.exit(1);
  }
  return email;
}

function userExists(email) {
  const out = JSON.parse(sql(`SELECT id FROM users WHERE email = ${quote(email)}`, true));
  return (out[0]?.results ?? []).length > 0;
}

switch (command) {
  case "list-users": {
    const out = JSON.parse(
      sql(
        "SELECT u.email, datetime(u.created_at/1000,'unixepoch') AS created, (SELECT COUNT(*) FROM sessions s WHERE s.user_id=u.id) AS devices, (SELECT COUNT(*) FROM books b WHERE b.user_id=u.id AND b.deleted=0) AS books FROM users u ORDER BY u.created_at",
        true
      )
    );
    console.table(out[0]?.results ?? []);
    break;
  }
  case "reset-password": {
    const email = requireEmail();
    if (!userExists(email)) {
      console.error("No such user.");
      process.exit(1);
    }
    const temp = randomBytes(9).toString("base64url");
    sql(`UPDATE users SET password_hash = ${quote(hashPassword(temp))} WHERE email = ${quote(email)}`);
    sql(`DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ${quote(email)})`);
    console.log(`Temporary password for ${email}: ${temp}`);
    console.log("Give it to the user and ask them to change it in Settings. All their devices were signed out.");
    break;
  }
  case "revoke-sessions": {
    const email = requireEmail();
    sql(`DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ${quote(email)})`);
    console.log(`Signed ${email} out of every device.`);
    break;
  }
  case "setup-admin": {
    if (adminConfigured() && !args.includes("--yes")) {
      console.error("Admin is already set up. Replacing it stops the old password and authenticator key from working.");
      console.error("Re-run with --yes to confirm.");
      process.exit(1);
    }
    const password = adminPassword();
    const secret = base32(randomBytes(20));
    sql(
      `INSERT INTO admin_credential (id, password_hash, totp_secret, last_totp_step, created_at) VALUES (1, ${quote(hashPassword(password))}, ${quote(secret)}, 0, ${Date.now()}) ON CONFLICT (id) DO UPDATE SET password_hash = excluded.password_hash, totp_secret = excluded.totp_secret, last_totp_step = 0, created_at = excluded.created_at`
    );
    sql("DELETE FROM admin_sessions");
    console.log("\nAdmin password (shown only now, save it in a password manager):");
    console.log(`  ${password}`);
    console.log("\nAuthenticator app: add an account, choose \"Enter a setup key\", time based.");
    console.log("  Account name: CashBook admin");
    console.log(`  Key: ${secret.match(/.{4}/g).join(" ")}`);
    console.log("\nOn a device that has the authenticator app, this link adds it instead:");
    console.log(`  otpauth://totp/CashBook:admin?secret=${secret}&issuer=CashBook`);
    console.log("\nThen open <your app address>/admin. Do not share or commit any of the above.");
    break;
  }
  case "disable-admin": {
    if (!args.includes("--yes")) {
      console.error("This removes the admin password and authenticator key. Re-run with --yes to confirm.");
      process.exit(1);
    }
    sql("DELETE FROM admin_credential");
    sql("DELETE FROM admin_sessions");
    console.log("Admin is turned off. Existing invites and accounts are unchanged.");
    break;
  }
  case "delete-user": {
    const email = requireEmail();
    if (!args.includes("--yes")) {
      console.error(`This permanently deletes ${email} and all their books and entries. Re-run with --yes to confirm.`);
      process.exit(1);
    }
    const who = `(SELECT id FROM users WHERE email = ${quote(email)})`;
    for (const table of ["transactions", "books", "sessions"]) sql(`DELETE FROM ${table} WHERE user_id = ${who}`);
    sql(`DELETE FROM users WHERE email = ${quote(email)}`);
    console.log(`Deleted ${email}.`);
    break;
  }
  default:
    console.error("Commands: list-users | reset-password <email> | revoke-sessions <email> | delete-user <email> --yes | setup-admin [--yes] | disable-admin --yes   (add --local for the dev database)");
    process.exit(1);
}
