import "server-only";
import { headers } from "next/headers";
import { getIdentity } from "../../cursor/identity";

export type SessionUser = { id: string; email: string; stage: string };

export async function getUser(): Promise<SessionUser | null> {
  const incoming = await headers();
  const forwarded = new Headers();
  for (const name of ["x-cursor-identity-v2", "x-cursor-identity"]) {
    const value = incoming.get(name);
    if (value) forwarded.set(name, value);
  }
  const identity = await getIdentity(forwarded);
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
