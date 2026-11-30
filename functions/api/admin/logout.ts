import { endAdminSession } from "../../../server/lib/adminAuth";
import type { Env } from "../../../server/lib/auth";
import { guard, json } from "../../../server/lib/http";

export const onRequestPost: PagesFunction<Env> = guard(async ({ request, env }) => {
  await endAdminSession(request, env.DB);
  return json({ ok: true });
});
