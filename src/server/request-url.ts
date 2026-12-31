import "server-only";
import { headers } from "next/headers";

export async function requestFromHeaders(path: string) {
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "127.0.0.1";
  const proto = headerList.get("x-forwarded-proto") ?? (host.startsWith("127.0.0.1") || host.startsWith("localhost") ? "http" : "https");
  return new Request(`${proto}://${host}${path}`);
}
