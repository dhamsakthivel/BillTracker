import "server-only";

export function grokPublished() {
  return (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
}

export function cloudflareLive() {
  return (process.env.BILL_TRACKER_LIVE?.trim() ?? "") === "1";
}

export function liveHost() {
  return grokPublished() || cloudflareLive();
}
