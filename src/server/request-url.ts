import "server-only";
import { headers } from "next/headers";

export async function requestFromHeaders(path: string) {
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "127.0.0.1";
  const proto = headerList.get("x-forwarded-proto") ?? (host.startsWith("127.0.0.1") || host.startsWith("localhost") ? "http" : "https");
  const forwarded = new Headers();
  for (const name of ["origin", "host", "x-forwarded-host"]) {
    const value = headerList.get(name);
    if (value) forwarded.set(name, value);
  }
  return new Request(`${proto}://${host}${path}`, { headers: forwarded });
}
