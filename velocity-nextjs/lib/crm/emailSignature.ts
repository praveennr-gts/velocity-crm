"use client";
// Email signature storage — the agent's signature, editable (SignatureEditor)
// and persisted to localStorage. Inserted into new emails by the composer.
// Backend persistence (per-agent, synced) is a future follow-up; localStorage
// is the v1 store so the editor works today.

const KEY = 'velocity:emailSignature';

// Default signature (matches the port-8000 original). Used until the agent
// edits + saves their own. Wire to real agent-profile fields later.
const AGENT_SIG = { name: 'Michael Gabriel', title: 'Real Estate Salesperson', phone: '917-747-7735', company: 'Affinity Real Estate', address: '44 East 74th Street', cityStateZip: 'New York, NY 10021' };

function buildSigHtml(sig: typeof AGENT_SIG): string {
  return '<div style="border-top:1px solid #e2e8f0;padding-top:12px;margin-top:8px;font-family:\'Open Sans\',Arial,sans-serif">'
    + '<div style="font-size:13px;font-weight:700;color:#1e293b">' + sig.name + '</div>'
    + '<div style="font-size:12px;color:#64748b;margin-top:2px">' + sig.title + '</div>'
    + '<div style="font-size:12px;color:#5a52e0;margin-top:4px">' + sig.phone + '</div>'
    + '<div style="font-size:12px;font-weight:600;color:#374151;margin-top:6px">' + sig.company + '</div>'
    + '<div style="font-size:11px;color:#94a3b8;margin-top:1px">' + sig.address + '</div>'
    + '<div style="font-size:11px;color:#94a3b8">' + sig.cityStateZip + '</div></div>';
}

export const DEFAULT_SIGNATURE_HTML = buildSigHtml(AGENT_SIG);

// Saved signature HTML, or the default if none saved yet.
export function getSignature(): string {
  if (typeof localStorage === 'undefined') return DEFAULT_SIGNATURE_HTML;
  try { return localStorage.getItem(KEY) ?? DEFAULT_SIGNATURE_HTML; } catch { return DEFAULT_SIGNATURE_HTML; }
}

export function setSignature(html: string): void {
  try { localStorage.setItem(KEY, html); } catch { /* ignore quota */ }
}

// Forget the saved signature → getSignature() returns the default again.
export function resetSignature(): void {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

// New-email body = a couple of blank lines so the agent types above their
// signature, then the signature block.
export function newEmailBodyHtml(): string {
  return '<div><br></div><div><br></div>' + getSignature();
}
