"use client";

// Phase 4 stub — Custom Pages management ships in Phase 4.
import type { BrokerWebsiteTheme } from "./theme";
import { defaultTheme } from "./theme";

interface CustomPagesProps {
	theme?: BrokerWebsiteTheme;
}

export default function CustomPages({ theme = defaultTheme }: CustomPagesProps) {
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
			Custom Pages — Phase 4
		</div>
	);
}
