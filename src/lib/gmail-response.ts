export function gmailSettingsBody(status: number, text: string) {
  if (status === 204 || text.trim() === "") return {};
  try {
    return JSON.parse(text) as { error?: { message?: string } };
  } catch {
    throw new Error("Gmail did not return settings");
  }
}
