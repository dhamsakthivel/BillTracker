export function mailCheckMessage(input: { bills: number; confirmation: boolean }) {
  if (input.bills === 1) return "A new bill is in Needs review.";
  if (input.bills > 1) return `${input.bills} new bills are in Needs review.`;
  if (input.confirmation) return "Gmail sent a forwarding confirmation. Confirm it on this page.";
  return "Checked for new mail. Nothing new arrived.";
}
