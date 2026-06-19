"use client";

// ── Auth shell ───────────────────────────────────────────────────────────────
// Shared frame for the /login and /signup routes. Carries the full-bleed brand
// gradient (reused verbatim from the original login), the white Gabriels
// wordmark, and a centered card whose left column hosts a Register/Login tab
// switcher + the active form, and whose right column shows the rebranded
// marketing feature panel. Deep-linking is handled by the routes themselves —
// /login seeds the Login tab, /signup seeds Register (via initialTab). Toggling
// tabs is pure client state: no navigation, so the view never remounts (the
// brand-dark reveal overlay plays once) and there's no router desync.

import React from "react";
import LoginForm from "./LoginForm";
import RegisterForm from "./RegisterForm";
import MarketingPanel from "./MarketingPanel";

// Same layered radial glow over the brand-dark surface used by the original
// login brand panel — the white logo is designed to sit on this treatment.
const BRAND_GRADIENT =
	"radial-gradient(120% 120% at 38% 28%, rgba(var(--primary-rgb),.30) 0%, rgba(var(--primary-rgb),0) 52%)," +
	"radial-gradient(90% 90% at 85% 92%, rgba(var(--primary-rgb),.12) 0%, rgba(var(--primary-rgb),0) 60%)," +
	"var(--brand-dark)";

type Tab = "login" | "register";

export default function AuthView({ initialTab }: { initialTab: Tab }) {
	const [tab, setTab] = React.useState<Tab>(initialTab);
	const year = new Date().getFullYear();

	// Stable ids for the WAI-ARIA tabs association: each tab has its own id and
	// the panel is labelled by whichever tab is active.
	const baseId        = React.useId();
	const registerTabId = `${baseId}-register-tab`;
	const loginTabId    = `${baseId}-login-tab`;
	const panelId       = `${baseId}-panel`;
	const activeTabId   = tab === "register" ? registerTabId : loginTabId;

	// Pure client-side switch. We deliberately do NOT push/replace the URL here:
	// /login and /signup are distinct App Router segments, so any history change
	// makes Next reconcile to the other segment, remounting this view (resetting
	// the tab and replaying the reveal overlay). The two routes already cover
	// deep-linking; in-page toggling just swaps the form.
	const selectTab = (next: Tab) => setTab(next);

	const tabClass = (t: Tab) =>
		`flex-1 pb-3 pt-1 text-14 font-semibold tracking-wide text-center border-b-2 transition-colors ${
			tab === t
				? "border-crm-primary text-crm-primary"
				: "border-transparent text-crm-sub hover:text-crm-text"
		}`;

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

					{/* Card */}
					<div className="w-full max-w-[880px] overflow-hidden rounded-xl bg-white shadow-crm-modal">
						<div className="flex flex-col md:flex-row">
							{/* ── Left: tabs + active form ─────────────────────────── */}
							<div className="flex flex-1 flex-col px-6 py-8 sm:px-10">
								<div role="tablist" aria-label="Sign in or register" className="mb-8 flex">
									<button
										role="tab"
										type="button"
										id={registerTabId}
										aria-selected={tab === "register"}
										aria-controls={panelId}
										onClick={() => selectTab("register")}
										className={tabClass("register")}
									>
										Register
									</button>
									<button
										role="tab"
										type="button"
										id={loginTabId}
										aria-selected={tab === "login"}
										aria-controls={panelId}
										onClick={() => selectTab("login")}
										className={tabClass("login")}
									>
										Login
									</button>
								</div>

								<div id={panelId} role="tabpanel" aria-labelledby={activeTabId} className="flex flex-1 justify-center">
									{tab === "login" ? (
										<LoginForm />
									) : (
										<RegisterForm onSwitchToLogin={() => selectTab("login")} />
									)}
								</div>
							</div>

							{/* ── Right: marketing feature panel ───────────────────── */}
							<div className="border-t border-crm-border bg-white px-6 py-8 sm:px-10 md:w-[42%] md:border-l md:border-t-0">
								<MarketingPanel />
							</div>
						</div>
					</div>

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
