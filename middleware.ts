import { NextRequest, NextResponse } from "next/server";

// Route prefixes that require authentication
const PROTECTED_PREFIXES = ["/dashboard"];

// Auth pages — redirect away from these if already logged in
const AUTH_PAGES = ["/login", "/signup"];

// Session cookie name(s). Must match what lib/auth/session.ts sets.
// Current: SESSION_COOKIE = "freelancepilot_session"
const SESSION_COOKIE_NAMES = ["freelancepilot_session"];

function hasSessionCookie(request: NextRequest): boolean {
  return SESSION_COOKIE_NAMES.some(
    (name) => request.cookies.get(name)?.value
  );
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAuthenticated = hasSessionCookie(request);

  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );
  const isAuthPage = AUTH_PAGES.includes(pathname);

  // Unauthenticated user trying to reach a protected page
  if (isProtected && !isAuthenticated) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    loginUrl.searchParams.set("reason", "auth-required");
    return NextResponse.redirect(loginUrl);
  }

  // Already-logged-in user visiting login/signup → send to dashboard
  if (isAuthPage && isAuthenticated) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/login", "/signup"],
};