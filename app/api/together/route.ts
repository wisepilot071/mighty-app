import { authed } from "@/lib/http";
import { togetherState } from "@/lib/together";

/** The Study together page's data: buddies, invites, the shared timer and who is online (names only). */
export const GET = authed(async (_req, user) => Response.json(await togetherState(user)));
