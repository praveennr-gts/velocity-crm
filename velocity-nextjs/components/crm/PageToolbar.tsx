"use client";
// Page toolbar — the dark `#283345` bar under the top-nav.
// Uses .ptb from the original global stylesheet (it's already in global.css).
// The original conditionally renders this on Dashboard/Contacts/Marketing;
// here every protected route gets one (simpler, matches the design pattern).
import { usePathname, useSearchParams } from 'next/navigation';

export default function PageToolbar({ title }: { title: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString() ? "?" + searchParams.toString() : "";
  // On the Contacts page the title reflects the active view: the pipeline reads
  // "Active Clients" and the provider sync reads "Sync Contacts"; list/grid keep
  // the page title ("Contacts").
  let label = title;
  if (pathname === '/contacts') {
    const sp = new URLSearchParams(search);
    const view = sp.get('view');
    label = sp.get('bin') === '1' ? 'Recycle Bin'
      : sp.get('dup') === '1' ? 'Duplicates'
      : view === 'active-clients' ? 'Active Clients'
      : view === 'sync' ? 'Sync Contacts'
      : title;
  }
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });
  return (
    <div className="ptb">
      <h1>{label.toUpperCase()}</h1>
      <div style={{ fontSize: 12, color: 'rgba(255,255,255,.55)', letterSpacing: '.4px' }}>{today}</div>
    </div>
  );
}
