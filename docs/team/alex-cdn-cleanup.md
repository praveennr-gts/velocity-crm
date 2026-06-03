# Follow-up task — Replace CDN globals with npm imports

Hey Claude — please make the following cleanups across the Listings codebase.
There are two separate issues to fix. Do them in one PR targeting `develop`.

---

## Issue 1 — html2canvas + jsPDF: CDN scripts → npm packages

### Background
`html2canvas` and `jspdf` are loaded via CDN `<script>` tags in `index.html`
and accessed as `window.html2canvas` / `window.jspdf` globals. Neither is
installed as an npm package. This loads them on every page even for users who
never visit the Listings tab.

### Step 1 — Install packages
```
cd crm/app
npm install html2canvas@1.4.1 jspdf@2.5.1
```

### Step 2 — Remove CDN script tags from `crm/app/index.html`
Delete these two lines:
```html
<script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
```

### Step 3 — Fix `crm/app/src/pages/ListingMarketingPanes.tsx`
Find all references to `window.html2canvas`, `window.jspdf`, `window.jsPDF`.
Add at the top of the file:
```typescript
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
```
Replace:
- `window.html2canvas(...)` → `html2canvas(...)`
- `const {jsPDF} = window.jspdf` → remove this line (jsPDF is already imported)
- `new window.jsPDF(...)` or `new window.jspdf.jsPDF(...)` → `new jsPDF(...)`
- `if (!window.jspdf || !window.html2canvas)` guards → remove (npm imports are always available)

### Step 4 — Fix `crm/app/src/legacy/listings.tsx`
Same pattern. Find all `window.html2canvas`, `window.jspdf`, `window.jsPDF` references.
Add at the top of the file (after existing imports):
```typescript
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
```
Apply the same replacements as Step 3.

---

## Issue 2 — Leaflet: `window.L` → ES import

### Background
`crm/app/src/legacy/listings-toolbar.tsx` uses Leaflet as a window global
(`window.L.map(...)`, `window.L.tileLayer(...)`, `window.L.marker(...)` etc.).
Leaflet is already installed as an npm package (`leaflet@1.9.4`). The window
global works by accident — Leaflet's npm build happens to expose `window.L`.
This is fragile and bypasses the module system.

### Fix
At the top of `crm/app/src/legacy/listings-toolbar.tsx`, add:
```typescript
import L from 'leaflet';
```
Then replace every `window.L.` reference with `L.` throughout the file.

---

## Step 5 — Verify build
```
cd crm/app
npm run build
```
No TypeScript errors, no Vite errors. Check that the PDF export and map still
work at runtime (Listings tab → Print/Suggest pane for PDF, map view for Leaflet).

---

## Step 6 — Commit and PR
Commit message:
```
fix: replace html2canvas/jspdf CDN scripts with npm imports; fix window.L → L in listings-toolbar
```

Open a PR targeting `develop`.
Include `docs/PR/<number>.md` backend notes — this PR has no backend impact,
follow the template in `docs/PR/_TEMPLATE.md`.

---

## Rollback
If npm type issues arise, the CDN approach still works as a fallback.
Revert `index.html` script tags and revert the import changes.
