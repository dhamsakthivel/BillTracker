export function MailText({ text }: { text: string }) {
  return (
    <blockquote className="mt-4 whitespace-pre-wrap break-words rounded-lg border border-[#e4e6ea] px-3 py-3 text-sm">
      {text}
    </blockquote>
  );
}
