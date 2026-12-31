import { redirect } from "next/navigation";
import { GoogleAuthForm } from "@/components/GoogleAuthForm";
import { getUser } from "@/server/auth";
import { googleLoginConfigured, loginRedirectUri } from "@/server/google-login";
import { liveHost } from "@/server/live";
import { requestFromHeaders } from "@/server/request-url";

export const dynamic = "force-dynamic";

export default async function CreateAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await getUser()) redirect("/home");
  const params = await searchParams;
  const request = await requestFromHeaders("/create-account");
  const googleReady = googleLoginConfigured() && Boolean(loginRedirectUri(request));
  return (
    <GoogleAuthForm
      title="Create an account"
      detail="Create the account with the Gmail address for this household."
      intent="signup"
      error={params.error}
      googleReady={googleReady}
      localSignIn={!liveHost()}
      otherHref="/login"
      otherLabel="Log in"
    />
  );
}
