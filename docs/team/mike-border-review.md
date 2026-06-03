# Design Check — Table Row Style in Activity & Listings Tabs

**To:** Mike  
**From:** Jeya  
**Re:** One visual difference found during design audit

---

Hi Mike,

During a design audit of the pages we've ported to TypeScript, I found one visual difference worth your call on.

**What's different:**
The Activity tab (Contact Detail page) and the Listings table currently use `borderCollapse: separate` with rounded corners on the first and last rows — giving the table a **card-like, grouped appearance**. The legacy JSX app uses standard flat table borders with sharp edges and a continuous divider line between rows.

**Why it matters:**
It's a subtle but noticeable difference in visual rhythm. The rounded style looks slightly more modern but deviates from the original design. Since you own the frontend design, I didn't touch it — just flagging it so you can decide which direction to keep.

**Options:**
1. Keep the current TypeScript version (rounded/card-like rows) — no change needed
2. Revert to the legacy flat-border style — I can make that change once you approve

Let me know which you prefer and I'll update accordingly.

Thanks,  
Jeya
