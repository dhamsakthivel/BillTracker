import { redirect } from "next/navigation";
import { GoogleAuthForm } from "@/components/GoogleAuthForm";
import { getUser } from "@/server/auth";
import { googleLoginConfigured, loginRedirectUri } from "@/server/google-login";
import { liveHost } from "@/server/live";
import { requestFromHeaders } from "@/server/request-url";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await getUser()) redirect("/home");
  const params = await searchParams;
  const request = await requestFromHeaders("/login");
  const googleReady = googleLoginConfigured() && Boolean(loginRedirectUri(request));
  return (
    <GoogleAuthForm
      title="Log in"
      detail="Use the Gmail account for this household."
      intent="login"
      error={params.error}
      googleReady={googleReady}
      localSignIn={!liveHost()}
      otherHref="/create-account"
      otherLabel="Create an account"
    />
  );
}
