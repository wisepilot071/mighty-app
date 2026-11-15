import { NextResponse, type NextRequest } from "next/server";

const COOKIE = process.env.NODE_ENV === "production" ? "__Host-mighty_session" : "mighty_session";

/**
 * A quick gate in front of everything: no session cookie means no student, so send them to the login page
 * (or answer 401 for API calls). This only checks that a cookie exists. Whether it is a real, unexpired
 * session is checked against the database by the page or route that handles the request.
 */
export function proxy(req: NextRequest) {
  if (req.cookies.has(COOKIE)) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|login|api/auth|api/cron|api/ical|.*\.(?:png|jpg|jpeg|svg|webp|ico|txt|woff2?)$).*)"],
};
