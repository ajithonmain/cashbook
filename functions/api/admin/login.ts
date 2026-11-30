import { adminLogin } from "../../../server/lib/adminAuth";
import type { Env } from "../../../server/lib/auth";
import { clientIp, guard, json, readJson } from "../../../server/lib/http";
import { validateAdminLogin } from "../../../server/lib/validate";

export const onRequestPost: PagesFunction<Env> = guard(async ({ request, env }) => {
  const { password, code } = validateAdminLogin(await readJson(request));
  return json({ token: await adminLogin(env.DB, password, code, clientIp(request)) });
});
