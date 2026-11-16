import { authed, rateLimit } from "@/lib/http";
import { issueRecoveryCode } from "@/lib/recovery";

/** Settings: make a new recovery code. The old one stops working at once; the new one is shown only now. */
export const POST = authed(async (_req, user) => {
  await rateLimit(`recovery-new:${user.id}`, 10, 3600);
  const recoveryCode = await issueRecoveryCode(user.id);
  return Response.json({ recoveryCode });
});
