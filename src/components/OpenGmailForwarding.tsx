"use client";

export function OpenGmailForwarding({ address }: { address: string }) {
  return (
    <a
      className="inline-flex items-center rounded-lg bg-[#0b5d63] px-3 text-white"
      href="https://mail.google.com/mail/u/0/#settings/fwdandpop"
      target="_blank"
      rel="noreferrer"
      onClick={() => {
        void navigator.clipboard.writeText(address);
      }}
    >
      Copy address and open Gmail
    </a>
  );
}
