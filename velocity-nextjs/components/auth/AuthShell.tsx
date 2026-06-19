"use client";

// ── Auth shell ───────────────────────────────────────────────────────────────
// Shared chrome for every auth route (/login, /signup, /verify-email): the
// full-bleed brand gradient over brand-dark, the white Gabriels wordmark, the
// slim footer, and the cross-dissolve reveal overlay. Callers supply the centered
// card as children — AuthView passes the tabbed login/register card, the
// verify-email page passes a status card. Keeping this in one place means every
// auth screen matches by construction.

import React from "react";

// Layered radial glow over the brand-dark surface — the white logo is designed
// to sit on this treatment.
const BRAND_GRADIENT =
	"radial-gradient(120% 120% at 38% 28%, rgba(var(--primary-rgb),.30) 0%, rgba(var(--primary-rgb),0) 52%)," +
	"radial-gradient(90% 90% at 85% 92%, rgba(var(--primary-rgb),.12) 0%, rgba(var(--primary-rgb),0) 60%)," +
	"var(--brand-dark)";

export default function AuthShell({ children }: { children: React.ReactNode }) {
	const year = new Date().getFullYear();
	return (
		<>
			<div className="relative h-full w-full overflow-y-auto" style={{ background: BRAND_GRADIENT }}>
				<div className="flex min-h-full flex-col items-center justify-center px-4 py-10">
					{/* Brand wordmark on the dark gradient */}
					<img
						src="/gabriels_logowhite.png"
						alt="Gabriels Digital Marketing Suite"
						width={757}
						height={157}
						className="mb-7 h-11 w-auto max-w-full md:h-14"
					/>

					{children}

					{/* Footer — sits on the dark gradient, so light text. */}
					<footer className="mt-7 text-center text-12 text-white/55">
						<nav className="flex items-center justify-center gap-3">
							<a href="/Terms-and-Conditions" className="transition-colors hover:text-white">Terms</a>
							<span aria-hidden>·</span>
							<a href="/Terms-and-Conditions" className="transition-colors hover:text-white">Privacy</a>
							<span aria-hidden>·</span>
							<a href="mailto:support@gabrielstech.com" className="transition-colors hover:text-white">Support</a>
						</nav>
						<p className="mt-2">© {year} Gabriels Technology Solutions</p>
					</footer>
				</div>
			</div>

			{/* Cross-dissolve receiver: covered in brand dark on first paint, fades
			    away on mount via a pure-CSS animation (continues the logout overlay).
			    CSS forwards-fill means it lands revealed even if the tab was hidden. */}
			<div aria-hidden className="vel-login-reveal" style={{ position: "fixed", inset: 0, zIndex: 60, background: "var(--brand-dark)", pointerEvents: "none" }} />
		</>
	);
}
