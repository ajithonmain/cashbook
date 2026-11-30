import type { Env } from "../../../server/lib/auth";
import { guard, HttpError, json } from "../../../server/lib/http";
import { generateInviteCode } from "../../../server/lib/invites";
import { activeSetupCodes, saveSetupCode } from "../../../server/lib/setupCode";

/** Replaces the setup code. Accounts and their data are not touched. */
export const onRequestPost: PagesFunction<Env> = guard(async ({ env }) => {
  // Replacing only: turning a static code back on is left to `npm run setup`.
  if ((await activeSetupCodes(env)).codes.length === 0) throw new HttpError(400, "There is no setup code to replace");
  const code = generateInviteCode();
  await saveSetupCode(env.DB, code);
  return json({ code }, 201);
});
