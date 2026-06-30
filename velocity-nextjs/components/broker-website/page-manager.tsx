"use client";

// Phase 4 stub — Page Manager ships in Phase 4.
import type { BrokerWebsiteTheme } from "./theme";
import { defaultTheme } from "./theme";

interface PageManagerProps {
	theme?: BrokerWebsiteTheme;
}

export default function PageManager({ theme = defaultTheme }: PageManagerProps) {
	const t = theme;
	return (
		<div
			className="rounded p-6 text-center text-[11px]"
			style={{
				border: `1px solid ${t.contentPanelBorder}`,
				background: t.contentPanelBg,
				color: t.contentPanelText
			}}
		>
			Page Manager — Phase 4
		</div>
	);
}
