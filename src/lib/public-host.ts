const PUBLIC_HOSTS = new Set(["myworldwisdom.com", "www.myworldwisdom.com"]);

export function allowedPublicHost(hostname: string) {
  const host = hostname.trim().toLowerCase();
  return (
    PUBLIC_HOSTS.has(host) ||
    host.endsWith(".workers.dev") ||
    host.endsWith(".apps.grok.bot")
  );
}

function callbackUrl(request: Request, path: string) {
  const url = new URL(request.url);
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost") {
    return `${url.origin}${path}`;
  }
  if (allowedPublicHost(url.hostname)) {
    return `https://${url.hostname}${path}`;
  }
  return "";
}

export function googleCallbackUrl(request: Request) {
  return callbackUrl(request, "/api/auth/google/callback");
}

export function gmailCallbackUrl(request: Request) {
  return callbackUrl(request, "/api/gmail/callback");
}

export function redirectForRequest(request: Request, path: string, configured: string) {
  const derived = callbackUrl(request, path);
  if (derived) return derived;
  const trimmed = configured.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed);
    if (url.pathname === path) return trimmed;
  } catch {
    return "";
  }
  return "";
}
