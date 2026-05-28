// Page toolbar — the dark `#283345` bar under the top-nav.
// Uses .ptb from the original global stylesheet (it's already in global.css).
// The original conditionally renders this on Dashboard/Contacts/Marketing;
// here every protected route gets one (simpler, matches the design pattern).

export default function PageToolbar({ title }: { title: string }) {
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });
  return (
    <div className="ptb">
      <h1>{title.toUpperCase()}</h1>
      <div style={{ fontSize: 12, color: 'rgba(255,255,255,.55)', letterSpacing: '.4px' }}>{today}</div>
    </div>
  );
}
