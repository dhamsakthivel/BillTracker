export const PREVIOUS_BILL_FILTER_QUERY =
  'subject:(bill OR invoice OR statement OR ebill OR "e-bill" OR "payment due" OR "amount due" OR "bill is ready" OR "statement is ready" OR "due date")';

export const EARLIER_BILL_FILTER_QUERY =
  'subject:(bill OR invoice OR statement OR ebill OR "e-bill" OR "payment due" OR "amount due" OR "bill is ready" OR "statement is ready" OR "due date" OR premium OR renewal OR insurance)';

export const BILL_FILTER_QUERY =
  'subject:(bill OR invoice OR statement OR ebill OR "e-bill" OR "payment due" OR "payment reminder" OR "amount due" OR "bill is ready" OR "statement is ready" OR "due date" OR premium OR renewal OR insurance)';

export const GMAIL_SETTINGS_SCOPE = "https://www.googleapis.com/auth/gmail.settings.basic";

export const GMAIL_SETTINGS_MISSING =
  "Google did not allow Gmail settings. Disconnect Gmail, connect again, and allow settings and filters.";

export function gmailSettingsGranted(scope: string | undefined) {
  const granted = scope?.trim() ?? "";
  if (!granted) return true;
  return granted.split(/\s+/).includes(GMAIL_SETTINGS_SCOPE);
}

export function gmailSetupError(message: string) {
  if (message.toLowerCase().includes("insufficient authentication scopes")) return GMAIL_SETTINGS_MISSING;
  return message;
}

export type ForwardingAddress = {
  forwardingEmail: string;
  verificationStatus: string;
};

export type GmailSetupStatus =
  | "not_configured"
  | "disconnected"
  | "needs_forwarding_approval"
  | "waiting_for_confirmation"
  | "filter_ready"
  | "error";

export function forwardingCreateNeedsOwner(status: number, message: string) {
  const text = message.toLowerCase();
  if (text.includes("insufficient authentication scopes")) return false;
  return (
    status === 403 ||
    text.includes("service account") ||
    text.includes("domain-wide") ||
    text.includes("domain wide")
  );
}

export function forwardingState(addresses: ForwardingAddress[], householdAddress: string) {
  const match = addresses.find(
    (row) => row.forwardingEmail.trim().toLowerCase() === householdAddress.trim().toLowerCase(),
  );
  if (!match) return "missing" as const;
  if (match.verificationStatus === "accepted") return "accepted" as const;
  return "pending" as const;
}

export function filterAlreadyForwards(
  filters: { criteria?: { query?: string | null } | null; action?: { forward?: string | null } | null }[],
  householdAddress: string,
) {
  const address = householdAddress.trim().toLowerCase();
  return filters.some(
    (filter) =>
      (filter.criteria?.query ?? "").trim() === BILL_FILTER_QUERY &&
      (filter.action?.forward ?? "").trim().toLowerCase() === address,
  );
}

export function previousBillFilterIds(
  filters: { id?: string; criteria?: { query?: string | null } | null; action?: { forward?: string | null } | null }[],
  householdAddress: string,
) {
  const address = householdAddress.trim().toLowerCase();
  return filters.flatMap((filter) => {
    const query = (filter.criteria?.query ?? "").trim();
    const forward = (filter.action?.forward ?? "").trim().toLowerCase();
    if (!filter.id || forward !== address) return [];
    if (query !== PREVIOUS_BILL_FILTER_QUERY && query !== EARLIER_BILL_FILTER_QUERY) return [];
    return [filter.id];
  });
}
