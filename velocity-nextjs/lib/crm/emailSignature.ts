"use client";
// Email signature store — the agent's signature, editable (SignatureEditor)
// and inserted into new emails by the composer. Persisted SERVER-SIDE per agent
// via the .NET API (CLM-19692): GET/PUT /dotnet-api/api/email/signature, JWT-gated.
// (Was localStorage in v1.) A module-level cache holds the last known value so
// repeated opens don't refetch and a fresh save is reflected immediately.

import { vDotnetApi } from './client';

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

// Last known signature HTML, or null if not yet fetched this session.
let cache: string | null = null;

// Saved signature HTML (or the default if the agent has none). Fetches from the
// API on first call and caches; subsequent calls return the cache unless `force`.
// On a network/API failure, falls back to the cache (or the default) so the
// composer/editor always have something to show.
export async function loadSignature(force = false): Promise<string> {
  if (cache !== null && !force) return cache;
  try {
    const res = await vDotnetApi.getSignature();
    cache = res?.signature ?? DEFAULT_SIGNATURE_HTML;
  } catch {
    if (cache === null) cache = DEFAULT_SIGNATURE_HTML;
  }
  return cache;
}

// Persist the agent's signature. Updates the cache on success so the next
// loadSignature()/newEmailBodyHtml() reflects it without a refetch. Throws on
// failure (callers should keep the editor open + surface the error).
export async function saveSignature(html: string): Promise<void> {
  await vDotnetApi.setSignature(html);
  cache = html;
}

// Forget the saved signature server-side → loadSignature() returns the default.
export async function resetSignature(): Promise<void> {
  await vDotnetApi.setSignature(null);
  cache = DEFAULT_SIGNATURE_HTML;
}

// New-email body = a couple of blank lines so the agent types above their
// signature, then the signature block.
export async function newEmailBodyHtml(): Promise<string> {
  return '<div><br></div><div><br></div>' + (await loadSignature());
}
