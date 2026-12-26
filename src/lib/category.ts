export const BILL_CATEGORIES = [
  "housing",
  "utilities",
  "phone_internet",
  "insurance",
  "transport",
  "tax",
  "subscriptions",
  "other",
] as const;

export type BillCategory = (typeof BILL_CATEGORIES)[number];

export const CATEGORY_LABEL: Record<BillCategory, string> = {
  housing: "Housing",
  utilities: "Utilities",
  phone_internet: "Phone and internet",
  insurance: "Insurance",
  transport: "Transport",
  tax: "Tax and government",
  subscriptions: "Subscriptions",
  other: "Other",
};

const RULES: { category: BillCategory; phrases: string[] }[] = [
  {
    category: "housing",
    phrases: [
      "mortgage",
      "rent",
      "condo",
      "strata",
      "landlord",
      "property management",
      "housing",
    ],
  },
  {
    category: "transport",
    phrases: ["gas station", "transit", "presto", "parking", "via rail", "go transit", "fuel"],
  },
  {
    category: "utilities",
    phrases: [
      "nova scotia power",
      "hydro one",
      "hydro quebec",
      "bc hydro",
      "manitoba hydro",
      "toronto hydro",
      "saskpower",
      "nb power",
      "newfoundland power",
      "maritime electric",
      "heritage gas",
      "liberty utilities",
      "enbridge",
      "epcor",
      "fortis",
      "emera",
      "hydro",
      "electric",
      "electricity",
      "power",
      "water",
      "sewer",
      "utility",
      "utilities",
      "gas",
    ],
  },
  {
    category: "phone_internet",
    phrases: [
      "public mobile",
      "virgin plus",
      "start ca",
      "bell",
      "rogers",
      "telus",
      "fido",
      "koodo",
      "virgin",
      "freedom",
      "shaw",
      "cogeco",
      "eastlink",
      "videotron",
      "sasktel",
      "teksavvy",
      "fizz",
      "chatr",
      "lucky",
      "primus",
      "distributel",
      "internet",
      "wireless",
      "mobile",
      "phone",
      "telecom",
    ],
  },
  {
    category: "insurance",
    phrases: [
      "insurance",
      "intact",
      "sonnet",
      "belair",
      "desjardins",
      "cooperators",
      "wawanesa",
      "td insurance",
    ],
  },
  {
    category: "tax",
    phrases: [
      "canada revenue",
      "revenue canada",
      "property tax",
      "municipal",
      "cra",
      "tax",
    ],
  },
  {
    category: "subscriptions",
    phrases: [
      "amazon prime",
      "youtube",
      "netflix",
      "spotify",
      "disney",
      "crave",
      "adobe",
      "apple",
      "subscription",
    ],
  },
];

export function isBillCategory(value: string | null | undefined): value is BillCategory {
  return BILL_CATEGORIES.includes(value as BillCategory);
}

export function categoryLabel(category: BillCategory) {
  return CATEGORY_LABEL[category];
}

export function normalizeBillerName(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function categoryFromBillerName(name: string): BillCategory {
  const normalized = ` ${normalizeBillerName(name)} `;
  if (normalized.trim() === "") return "other";
  for (const rule of RULES) {
    for (const phrase of rule.phrases) {
      const needle = ` ${normalizeBillerName(phrase)} `;
      if (needle.trim() !== "" && normalized.includes(needle)) return rule.category;
    }
  }
  return "other";
}

export function resolveCategory(stored: string | null | undefined, billerName: string): BillCategory {
  if (isBillCategory(stored)) return stored;
  return categoryFromBillerName(billerName);
}
