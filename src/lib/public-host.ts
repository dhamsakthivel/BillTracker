const PUBLIC_HOSTS = new Set(["myworldwisdom.com", "www.myworldwisdom.com"]);
const GROK_APP_HOST = "home-bill-tracker.apps.grok.bot";

export function allowedPublicHost(hostname: string) {
  const host = hostname.trim().toLowerCase();
  return (
    PUBLIC_HOSTS.has(host) ||
    host.endsWith(".workers.dev") ||
    host.endsWith(".apps.grok.bot")
  );
}

function hostnameOf(value: string | null) {
  const raw = value?.split(",")[0]?.trim() ?? "";
  if (!raw) return "";
  try {
    return new URL(raw.includes("://") ? raw : `https://${raw}`).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function localHost(hostname: string) {
  return hostname === "127.0.0.1" || hostname === "localhost";
}

export function publicHostname(request: Request) {
  const requestHost = new URL(request.url).hostname.toLowerCase();
  const candidates = [
    requestHost,
    hostnameOf(request.headers.get("origin")),
    hostnameOf(request.headers.get("x-forwarded-host")),
    hostnameOf(request.headers.get("host")),
  ];
  for (const host of candidates) {
    if (localHost(host) || allowedPublicHost(host)) return host;
  }
  if ((process.env.CURSOR_APP_ID?.trim() ?? "") !== "") return GROK_APP_HOST;
  return "";
}

function callbackUrl(request: Request, path: string) {
  const host = publicHostname(request);
  if (!host) return "";
  if (localHost(host)) {
    const url = new URL(request.url);
    const origin = localHost(url.hostname) ? url.origin : `http://${host}`;
    return `${origin}${path}`;
  }
  return `https://${host}${path}`;
}

export function requestIsHttps(request: Request) {
  const host = publicHostname(request);
  if (host && !localHost(host)) return true;
  return new URL(request.url).protocol === "https:";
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
