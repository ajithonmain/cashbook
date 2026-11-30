import { requireAdmin } from "../../../server/lib/adminAuth";
import type { Env } from "../../../server/lib/auth";
import { guard } from "../../../server/lib/http";

// Admin routes do not use user accounts: everything here except login needs an admin session token.
export const onRequest: PagesFunction<Env> = guard(async (context) => {
  const { pathname } = new URL(context.request.url);
  if (pathname !== "/api/admin/login") await requireAdmin(context.request, context.env.DB);
  return context.next();
});
