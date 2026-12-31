"use client";

import { useState } from "react";

export function CopyAddress({
  address,
  label = "Copy address",
}: {
  address: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="rounded-lg bg-[#0b5d63] px-3 text-white"
      onClick={async () => {
        await navigator.clipboard.writeText(address);
        setCopied(true);
      }}
    >
      {copied ? "Copied" : label}
    </button>
  );
}
