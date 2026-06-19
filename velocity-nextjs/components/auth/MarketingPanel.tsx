// ── Auth marketing panel ─────────────────────────────────────────────────────
// The right-hand "what you get" column on the login/register card. Structure is
// carried over from the legacy CityHomes register screen (Agent Profile / Agent
// Website / Property Website / Velocity CRM) but the copy is rebranded to the
// Velocity Marketing Suite and styled with our CRM design tokens.

import React from "react";

interface Feature {
	title: string;
	body: string;
}

const FEATURES: Feature[] = [
	{
		title: "Agent Profile",
		body: "Update your agent profile in minutes and get better exposure across the Velocity network.",
	},
	{
		title: "Agent Website",
		body: "Your own agent website created instantly — technology, data and content included.",
	},
	{
		title: "Property Website",
		body: "Represent your exclusive listings and impress sellers with a property website created instantly.",
	},
	{
		title: "Velocity CRM",
		body: "CRM, lead management and marketing tools to increase productivity, accelerate sales and generate more revenue.",
	},
];

export default function MarketingPanel({ className = "" }: { className?: string }) {
	return (
		<div className={className}>
			<ul className="flex flex-col gap-6">
				{FEATURES.map((f) => (
					<li key={f.title}>
						<h3 className="text-13 font-bold uppercase tracking-wide text-crm-name">{f.title}</h3>
						{/* Body intentionally uses slate-500 (#64748b), NOT crm-sub (#94a3b8):
						    on this white panel crm-sub is ~2.6:1 contrast (fails WCAG AA),
						    while slate-500 is ~4.8:1 (passes). #64748b is already the app's
						    secondary-text gray (see styles/globals.css). crm-text (#334155)
						    is reserved for primary body copy and reads too heavy here. */}
						<p className="mt-1 text-13 leading-relaxed text-slate-500">{f.body}</p>
					</li>
				))}
			</ul>
		</div>
	);
}
