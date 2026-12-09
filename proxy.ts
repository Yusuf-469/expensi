import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/server/session";

const APP_PREFIXES = ["/dashboard", "/expenses", "/friends", "/groups", "/analytics", "/activity", "/account", "/sql-lab"];

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const session = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);

  if (APP_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) && !session) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  if (pathname === "/login" && session) {
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/login", "/dashboard/:path*", "/expenses/:path*", "/friends/:path*", "/groups/:path*", "/analytics/:path*", "/activity/:path*", "/account/:path*", "/sql-lab/:path*"],
};
