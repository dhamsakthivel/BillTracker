import "server-only";
import {
  BILL_FILTER_QUERY,
  filterAlreadyForwards,
  previousBillFilterIds,
  forwardingCreateNeedsOwner,
  forwardingState,
  gmailSetupError,
  type ForwardingAddress,
  type GmailSetupStatus,
} from "@/lib/gmail-filter";
import { requireHousehold } from "../data/households";
import { gmailSettingsBody } from "@/lib/gmail-response";
import { inboundDomain } from "../inbound/parse";
import { db } from "../db";
import { decryptSecret, encryptSecret } from "./crypto";
import { accessTokenFromRefresh, gmailConfigured } from "./oauth";

type ConnectionRow = {
  google_email: string;
  refresh_token_enc: string;
  setup_status: GmailSetupStatus;
  setup_detail: string | null;
  filter_id: string | null;
};

async function gmailConnection() {
  const household = await requireHousehold();
  return gmailConnectionFor(household.id);
}

export async function gmailSetup() {
  const connection = await gmailConnection();
  if (!connection) return null;
  return {
    email: connection.google_email,
    status: connection.setup_status,
    detail: connection.setup_detail,
  };
}

export async function saveGmailConnection(email: string, refreshToken: string) {
  const household = await requireHousehold();
  if (household.role !== "owner") throw new Error("Only the owner can connect Gmail");
  await db().query(
    `insert into public.gmail_connections
      (household_id, google_email, refresh_token_enc, setup_status, setup_detail, filter_id, updated_at)
     values ($1, $2, $3, 'needs_forwarding_approval', null, null, now())
     on conflict (household_id) do update
       set google_email = excluded.google_email,
           refresh_token_enc = excluded.refresh_token_enc,
           setup_status = 'needs_forwarding_approval',
           setup_detail = null,
           filter_id = null,
           updated_at = now()`,
    [household.id, email, await encryptSecret(refreshToken)],
  );
}

export async function disconnectGmail() {
  const household = await requireHousehold();
  if (household.role !== "owner") throw new Error("Only the owner can disconnect Gmail");
  await db().query("delete from public.gmail_connections where household_id = $1", [household.id]);
}

export async function finishGmailFilterSetup() {
  if (!gmailConfigured()) return;
  const household = await requireHousehold();
  if (household.role !== "owner") return;
  await finishGmailFilterSetupFor(household.id);
}

export async function finishGmailFilterSetupFor(householdId: string) {
  if (!gmailConfigured()) return;
  const connection = await gmailConnectionFor(householdId);
  if (!connection) return;
  const localPart = await activeAddressFor(householdId);
  if (!localPart) return;
  const address = `${localPart}@${inboundDomain()}`;
  try {
    const accessToken = await accessTokenFromRefresh(await decryptSecret(connection.refresh_token_enc));
    const addresses = await listForwardingAddresses(accessToken);
    let state = forwardingState(addresses, address);
    if (state === "missing") {
      const created = await tryCreateForwardingAddress(accessToken, address);
      if (created.address) state = forwardingState([created.address], address);
      else if (created.needsOwner) {
        await saveStatus(
          householdId,
          "needs_forwarding_approval",
          "Add this address in Gmail. The app finishes the rest.",
        );
        return;
      }
    }
    if (state !== "accepted") {
      await saveStatus(
        householdId,
        state === "pending" ? "waiting_for_confirmation" : "needs_forwarding_approval",
        state === "pending"
          ? "Waiting for Gmail to confirm the forwarding address."
          : "Add this address in Gmail. The app finishes the rest.",
      );
      return;
    }
    const filters = await listFilters(accessToken);
    for (const filterId of previousBillFilterIds(filters, address)) {
      await deleteFilter(accessToken, filterId);
    }
    const currentFilters = previousBillFilterIds(filters, address).length ? await listFilters(accessToken) : filters;
    if (filterAlreadyForwards(currentFilters, address)) {
      const existing = currentFilters.find(
        (filter) =>
          (filter.criteria?.query ?? "").trim() === BILL_FILTER_QUERY &&
          (filter.action?.forward ?? "").trim().toLowerCase() === address.toLowerCase(),
      );
      await stopAccountForwarding(accessToken, address);
      await saveStatus(householdId, "filter_ready", "Bill mail forwards to this household.", existing?.id ?? null);
      return;
    }
    const created = await createBillFilter(accessToken, address);
    await stopAccountForwarding(accessToken, address);
    await saveStatus(householdId, "filter_ready", "Bill mail forwards to this household.", created.id ?? null);
  } catch (error) {
    const detail = gmailSetupError(error instanceof Error ? error.message : "Gmail filter setup failed");
    await saveStatus(householdId, "error", detail);
  }
}

async function gmailConnectionFor(householdId: string) {
  const result = await db().query(
    `select google_email, refresh_token_enc, setup_status, setup_detail, filter_id
     from public.gmail_connections where household_id = $1`,
    [householdId],
  );
  return (result.rows[0] as ConnectionRow | undefined) ?? null;
}

async function activeAddressFor(householdId: string) {
  const result = await db().query(
    `select local_part from public.inbound_addresses
     where household_id = $1 and active = true
     order by created_at desc limit 1`,
    [householdId],
  );
  return result.rows[0]?.local_part as string | undefined;
}

async function saveStatus(
  householdId: string,
  status: GmailSetupStatus,
  detail: string,
  filterId: string | null = null,
) {
  await db().query(
    `update public.gmail_connections
     set setup_status = $2, setup_detail = $3, filter_id = coalesce($4, filter_id), updated_at = now()
     where household_id = $1`,
    [householdId, status, detail, filterId],
  );
}

async function gmailGet(accessToken: string, path: string) {
  const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/settings/${path}`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  const body = gmailSettingsBody(response.status, await response.text());
  if (!response.ok) throw new Error(body.error?.message || "Gmail did not return settings");
  return body;
}

async function stopAccountForwarding(accessToken: string, address: string) {
  const current = (await gmailGet(accessToken, "autoForwarding")) as {
    enabled?: boolean;
    emailAddress?: string;
  };
  if (!current.enabled) return;
  if ((current.emailAddress ?? "").trim().toLowerCase() !== address.trim().toLowerCase()) return;
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/settings/autoForwarding", {
    method: "PUT",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ enabled: false }),
  });
  if (!response.ok) return;
}

async function listForwardingAddresses(accessToken: string) {
  const body = (await gmailGet(accessToken, "forwardingAddresses")) as {
    forwardingAddresses?: ForwardingAddress[];
  };
  return body.forwardingAddresses ?? [];
}

async function listFilters(accessToken: string) {
  const body = (await gmailGet(accessToken, "filters")) as {
    filter?: { id?: string; criteria?: { query?: string }; action?: { forward?: string } }[];
  };
  return body.filter ?? [];
}

async function tryCreateForwardingAddress(accessToken: string, address: string) {
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/settings/forwardingAddresses", {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ forwardingEmail: address }),
  });
  const body = gmailSettingsBody(response.status, await response.text()) as ForwardingAddress & {
    error?: { message?: string };
  };
  if (!response.ok) {
    return {
      address: null,
      needsOwner: forwardingCreateNeedsOwner(response.status, body.error?.message ?? ""),
    };
  }
  if (!body.forwardingEmail) {
    return {
      address: { forwardingEmail: address, verificationStatus: "pending" },
      needsOwner: false,
    };
  }
  return { address: body, needsOwner: false };
}

async function deleteFilter(accessToken: string, filterId: string) {
  const response = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/settings/filters/${encodeURIComponent(filterId)}`,
    {
      method: "DELETE",
      headers: { authorization: `Bearer ${accessToken}` },
    },
  );
  if (!response.ok && response.status !== 404) {
    throw new Error("Gmail did not replace the earlier bill filter");
  }
}

async function createBillFilter(accessToken: string, address: string) {
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/settings/filters", {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      criteria: { query: BILL_FILTER_QUERY },
      action: { forward: address },
    }),
  });
  const body = gmailSettingsBody(response.status, await response.text()) as {
    id?: string;
    error?: { message?: string };
  };
  if (!response.ok) throw new Error(body.error?.message || "Gmail did not create the bill filter");
  return body;
}
