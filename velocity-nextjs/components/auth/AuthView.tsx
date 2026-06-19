"use client";

// ── Auth view (login / register) ─────────────────────────────────────────────
// The centered card for the /login and /signup routes: a Register/Login tab
// switcher + the active form on the left, the rebranded marketing feature panel
// on the right. The surrounding chrome (gradient, logo, footer, reveal overlay)
// lives in <AuthShell>. Deep-linking is handled by the routes themselves —
// /login seeds the Login tab, /signup seeds Register (via initialTab). Toggling
// tabs is pure client state: no navigation, so the view never remounts and
// there's no router desync.

import React from "react";
import AuthShell from "./AuthShell";
import LoginForm from "./LoginForm";
import RegisterForm from "./RegisterForm";
import MarketingPanel from "./MarketingPanel";

type Tab = "login" | "register";

export default function AuthView({ initialTab }: { initialTab: Tab }) {
	const [tab, setTab] = React.useState<Tab>(initialTab);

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
		<AuthShell>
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
		</AuthShell>
	);
}
