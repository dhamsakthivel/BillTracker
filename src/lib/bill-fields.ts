const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const AMOUNT_LABEL =
  /(?:amount due|total due|balance due|premium due|payment due|amount payable|please pay)\s*[:\-]?\s*(?:cad|cdn|\$)?\s*\$?\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{2})|[0-9]+\.[0-9]{2})/i;

const DATE_LABEL =
  /(?:due date|due on|due by|payment due|pay by|payable by)\s*[:\-]?\s*([A-Za-z]{3,9}\.?\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\.?,?\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i;

export type BillFields = {
  amountDueCents: number | null;
  dueOn: string | null;
};

export function extractBillFields(text: string): BillFields {
  const source = text.replace(/\u00a0/g, " ");
  return {
    amountDueCents: readAmount(source),
    dueOn: readDueDate(source),
  };
}

function readAmount(text: string) {
  const labeled = text.match(AMOUNT_LABEL);
  if (!labeled) return null;
  const normalized = labeled[1].replace(/,/g, "");
  const dollars = Number(normalized);
  if (!Number.isFinite(dollars) || dollars < 0) return null;
  return Math.round(dollars * 100);
}

function readDueDate(text: string) {
  const labeled = text.match(DATE_LABEL);
  if (!labeled) return null;
  return normalizeDate(labeled[1]);
}

function normalizeDate(raw: string) {
  const value = raw.replace(/\./g, "").replace(/,/g, " ").replace(/\s+/g, " ").trim();
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const named = value.match(/^([A-Za-z]+)\s+(\d{1,2})\s+(\d{4})$/);
  if (named) {
    const month = MONTHS[named[1].toLowerCase()];
    if (!month) return null;
    return validDate(Number(named[3]), month, Number(named[2]));
  }

  const dayFirstName = value.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (dayFirstName) {
    const month = MONTHS[dayFirstName[2].toLowerCase()];
    if (!month) return null;
    return validDate(Number(dayFirstName[3]), month, Number(dayFirstName[1]));
  }

  const numeric = value.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (!numeric) return null;
  const first = Number(numeric[1]);
  const second = Number(numeric[2]);
  const year = numeric[3].length === 2 ? 2000 + Number(numeric[3]) : Number(numeric[3]);
  if (first > 12 && second <= 12) return validDate(year, second, first);
  if (second > 12 && first <= 12) return validDate(year, first, second);
  return validDate(year, second, first);
}

function validDate(year: number, month: number, day: number) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
