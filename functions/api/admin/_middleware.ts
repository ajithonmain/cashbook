import { isAdmin, type AuthData, type Env } from "../../../server/lib/auth";
import { guard, HttpError } from "../../../server/lib/http";

// Runs after functions/api/_middleware.ts, so data.user is already the authenticated caller.
export const onRequest: PagesFunction<Env, string, AuthData> = guard(async (context) => {
  if (!(await isAdmin(context.env.DB, context.data.user.id))) throw new HttpError(403, "Admin access required");
  return context.next();
});
