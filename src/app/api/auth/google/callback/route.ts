import {
  accountIdForGoogle,
  clearStateCookie,
  cookieValue,
  createSession,
  OAUTH_STATE_COOKIE,
  sessionCookie,
  takeLoginState,
} from "@/server/accounts";
import { safeEqual } from "@/server/crypto";
import { finishGoogleLogin } from "@/server/google-login";
import { requestIsHttps } from "@/lib/public-host";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function redirect(location: string, cookies: string[]) {
  const headers = new Headers({ Location: location });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const secure = requestIsHttps(request);
  const clear = [clearStateCookie(secure)];
  if (url.searchParams.get("error")) {
    return redirect("/login?error=Google%20sign-in%20was%20cancelled", clear);
  }
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  const cookieState = cookieValue(request.headers.get("cookie"), OAUTH_STATE_COOKIE);
  try {
    if (!code || !state || !cookieState || !safeEqual(state, cookieState)) {
      throw new Error("Google sign-in expired. Start again.");
    }
    const intent = await takeLoginState(state);
    if (!intent) throw new Error("Google sign-in expired. Start again.");
    const google = await finishGoogleLogin(request, code);
    const accountId = await accountIdForGoogle({
      googleSub: google.googleSub,
      email: google.email,
      intent,
      stage: "production",
    });
    if (!accountId) {
      return redirect("/create-account?error=No%20account%20uses%20this%20Gmail%20address%20yet.", clear);
    }
    const token = await createSession(accountId);
    return redirect("/home", [...clear, sessionCookie(token, secure)]);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Google sign-in failed";
    return redirect(`/login?error=${encodeURIComponent(message)}`, clear);
  }
}
