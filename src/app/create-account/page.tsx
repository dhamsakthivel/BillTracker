import { redirect } from "next/navigation";
import { GoogleAuthForm } from "@/components/GoogleAuthForm";
import { getUser } from "@/server/auth";
import { googleLoginConfigured, loginRedirectUri } from "@/server/google-login";

export const dynamic = "force-dynamic";

export default async function CreateAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await getUser()) redirect("/home");
  const params = await searchParams;
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  const request = new Request("http://127.0.0.1/create-account");
  const googleReady =
    googleLoginConfigured() &&
    (published ? Boolean(process.env.GOOGLE_LOGIN_REDIRECT_URI?.trim()) : Boolean(loginRedirectUri(request)));
  return (
    <GoogleAuthForm
      title="Create an account"
      detail="Create the account with the Gmail address for this household."
      intent="signup"
      error={params.error}
      googleReady={googleReady}
      localSignIn={!published}
      otherHref="/login"
      otherLabel="Log in"
    />
  );
}
