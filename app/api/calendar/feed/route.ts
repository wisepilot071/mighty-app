import { authed } from "@/lib/http";
import { currentFeedToken, disableFeed, feedPath, newFeedToken } from "@/lib/calendar-feed";

const urlFor = (req: Request, token: string) => `${new URL(req.url).origin}${feedPath(token)}`;

/** Is phone calendar sync on for the signed-in student, and what is their link. */
export const GET = authed(async (req, user) => {
  const token = currentFeedToken(user);
  return Response.json({ enabled: !!token, url: token ? urlFor(req, token) : null });
});

/** Turn sync on, or make a new link (the old one stops working). */
export const POST = authed(async (req, user) => {
  const token = await newFeedToken(user.id);
  return Response.json({ enabled: true, url: urlFor(req, token) });
});

/** Turn sync off. The link stops working at once. */
export const DELETE = authed(async (_req, user) => {
  await disableFeed(user.id);
  return Response.json({ enabled: false, url: null });
});
