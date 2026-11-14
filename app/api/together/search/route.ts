import { authed, rateLimit } from "@/lib/http";
import { searchPeople } from "@/lib/together";

/** Look up a classmate by name. Two letters minimum, 20 results at most, never anyone who has hidden themselves. */
export const GET = authed(async (req, user) => {
  await rateLimit(`tsearch:${user.id}`, 40, 60);
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return Response.json({ people: await searchPeople(user, q) });
});
