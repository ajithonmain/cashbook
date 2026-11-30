import { isAdmin, type AuthData, type Env } from "../../../server/lib/auth";
import { guard, json } from "../../../server/lib/http";

export const onRequestGet: PagesFunction<Env, string, AuthData> = guard(async ({ env, data }) => {
  // False rather than a 500 if migration 0004 has not been applied yet.
  const admin = await isAdmin(env.DB, data.user.id).catch(() => false);
  return json({ user: data.user, sessionId: data.sessionId, isAdmin: admin });
});
