import { redirect } from "next/navigation";
import { GoogleAuthForm } from "@/components/GoogleAuthForm";
import { getUser } from "@/server/auth";
import { googleLoginConfigured, loginRedirectUri } from "@/server/google-login";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await getUser()) redirect("/home");
  const params = await searchParams;
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  const request = new Request("http://127.0.0.1/login");
  const googleReady =
    googleLoginConfigured() &&
    (published ? Boolean(process.env.GOOGLE_LOGIN_REDIRECT_URI?.trim()) : Boolean(loginRedirectUri(request)));
  return (
    <GoogleAuthForm
      title="Log in"
      detail="Use the Gmail account for this household."
      intent="login"
      error={params.error}
      googleReady={googleReady}
      localSignIn={!published}
      otherHref="/create-account"
      otherLabel="Create an account"
    />
  );
}
