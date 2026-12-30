import "server-only";
import { headers } from "next/headers";
import { getIdentity } from "../../cursor/identity";
import { accountForSession, cookieValue, SESSION_COOKIE } from "./accounts";

export type SessionUser = { id: string; email: string; stage: string };

function published() {
  return (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
}

export async function getUser(): Promise<SessionUser | null> {
  const headerList = await headers();
  const session = await accountForSession(cookieValue(headerList.get("cookie"), SESSION_COOKIE));
  if (session) {
    return { id: session.id, email: session.email, stage: "production" };
  }
  if (!published()) return null;
  const identity = await getIdentity(headerList);
  if (!identity.verified || identity.kind !== "person") return null;
  return {
    id: identity.sub,
    email: identity.email.trim().toLowerCase(),
    stage: identity.stage === "preview" ? "preview" : "production",
  };
}

export async function requireUser() {
  const user = await getUser();
  if (!user) throw new Error("Sign in required");
  return user;
}
