import { isGoogleForwardingMail, matchingLocalParts } from "@/server/inbound/parse";

export const MAIL_LIST_LIMIT = 20;
export const MAIL_FETCH_LIMIT = 4;

export function addressList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (typeof value === "string" && value.trim()) return [value];
  return [];
}

export function mailRecipients(item: { to?: unknown; received_for?: unknown }) {
  return [...addressList(item.to), ...addressList(item.received_for)];
}

export function mailBelongsToHousehold(recipients: string[], localPart: string) {
  if (recipients.length === 0) return true;
  return matchingLocalParts(recipients).includes(localPart);
}

function isForwardingListItem(item: { from?: unknown; subject?: unknown }) {
  const from = typeof item.from === "string" ? item.from : "";
  const subject = typeof item.subject === "string" ? item.subject : "";
  return isGoogleForwardingMail(from, subject);
}

export function mailIdsToFetch(
  items: { id: string; to?: unknown; received_for?: unknown; from?: unknown; subject?: unknown }[],
  localPart: string,
  processedIds: Set<string>,
  fetchLimit = MAIL_FETCH_LIMIT,
) {
  const pending = items.filter((item) => {
    if (!item.id || processedIds.has(item.id)) return false;
    return mailBelongsToHousehold(mailRecipients(item), localPart);
  });
  const ordered = [
    ...pending.filter((item) => isForwardingListItem(item)),
    ...pending.filter((item) => !isForwardingListItem(item)),
  ];
  return ordered.slice(0, fetchLimit).map((item) => item.id);
}
