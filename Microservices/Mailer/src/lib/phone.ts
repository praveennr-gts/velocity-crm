/**
 * Formats a phone number string to E.164 (+1XXXXXXXXXX) or returns null if invalid.
 */
export function formatPhoneE164(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  return null;
}

/**
 * Formats a comma-separated list of phone numbers to E.164, filtering out invalid entries.
 */
export function formatPhoneList(csv: string): string[] {
  return csv
    .split(',')
    .map((p) => formatPhoneE164(p.trim()))
    .filter((p): p is string => p !== null);
}
