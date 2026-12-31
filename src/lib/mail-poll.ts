import { matchingLocalParts } from "@/server/inbound/parse";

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

export function mailIdsToFetch(
  items: { id: string; to?: unknown; received_for?: unknown }[],
  localPart: string,
  processedIds: Set<string>,
  fetchLimit = MAIL_FETCH_LIMIT,
) {
  const ids: string[] = [];
  for (const item of items) {
    if (!item.id || processedIds.has(item.id)) continue;
    if (!mailBelongsToHousehold(mailRecipients(item), localPart)) continue;
    ids.push(item.id);
    if (ids.length >= fetchLimit) break;
  }
  return ids;
}
