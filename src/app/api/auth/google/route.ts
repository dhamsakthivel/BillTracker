import { startGoogleLogin } from "@/server/google-login";
import { stateCookie } from "@/server/accounts";
import { requestIsHttps } from "@/lib/public-host";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const intent = url.searchParams.get("intent") === "signup" ? "signup" : "login";
  const back = intent === "signup" ? "/create-account" : "/login";
  try {
    const started = await startGoogleLogin(request, intent);
    const secure = requestIsHttps(request);
    return new Response(null, {
      status: 303,
      headers: {
        Location: started.url,
        "Set-Cookie": stateCookie(started.state, secure),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not start Google sign-in";
    return new Response(null, {
      status: 303,
      headers: { Location: `${back}?error=${encodeURIComponent(message)}` },
    });
  }
}
