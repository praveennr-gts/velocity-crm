"use client";

// Admin-only stub — no adminV4 accounts in Velocity. Returns null.
import type { BrokerWebsiteTheme } from "./theme";
import { defaultTheme } from "./theme";

interface AdminStaticPagesProps {
	theme?: BrokerWebsiteTheme;
}

export default function AdminStaticPages({ theme: _theme = defaultTheme }: AdminStaticPagesProps) {
	return null;
}
