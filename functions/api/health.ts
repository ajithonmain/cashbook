import type { Env } from "../../server/lib/auth";
import { json } from "../../server/lib/http";
import { hasUsableInvite } from "../../server/lib/invites";
import { activeSetupCodes } from "../../server/lib/setupCode";

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  let signup: "open" | "invite" | "closed" = "closed";
  if (env.ALLOW_SIGNUP === "true") signup = "open";
  else if (
    env.INVITE_CODE ||
    (await activeSetupCodes(env).then((s) => s.codes.length > 0, () => false)) ||
    (await hasUsableInvite(env.DB).catch(() => false))
  ) {
    signup = "invite";
  }
  return json({ ok: true, signup });
};
