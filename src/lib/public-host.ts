const PUBLIC_HOSTS = new Set(["myworldwisdom.com", "www.myworldwisdom.com"]);

export function allowedPublicHost(hostname: string) {
  const host = hostname.trim().toLowerCase();
  return PUBLIC_HOSTS.has(host) || host.endsWith(".workers.dev");
}

export function googleCallbackUrl(request: Request) {
  const url = new URL(request.url);
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost") {
    return `${url.origin}/api/auth/google/callback`;
  }
  if (allowedPublicHost(url.hostname)) {
    return `https://${url.hostname}/api/auth/google/callback`;
  }
  return "";
}
