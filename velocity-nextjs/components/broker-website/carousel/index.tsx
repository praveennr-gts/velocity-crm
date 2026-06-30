"use client";

// Phase 3 stub — Media Carousel UI ships in Phase 3.
import type { BrokerWebsiteTheme } from "../theme";
import { defaultTheme } from "../theme";

interface CarouselProps {
	subTabId: string;
	theme?: BrokerWebsiteTheme;
}

export default function Carousel({ subTabId: _subTabId, theme = defaultTheme }: CarouselProps) {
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
			Media Carousel — Phase 3
		</div>
	);
}
