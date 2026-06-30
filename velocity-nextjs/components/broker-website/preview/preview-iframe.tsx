"use client";

// Phase 5 stub — Live Preview ships in Phase 5.
import type { BrokerWebsiteTheme } from "../theme";
import { defaultTheme } from "../theme";

interface PreviewIframeProps {
	theme?: BrokerWebsiteTheme;
}

export default function PreviewIframe({ theme = defaultTheme }: PreviewIframeProps) {
	const t = theme;
	return (
		<div
			className="flex items-center justify-center h-full text-[11px]"
			style={{ color: t.contentPanelText }}
		>
			Live Preview — Phase 5
		</div>
	);
}
