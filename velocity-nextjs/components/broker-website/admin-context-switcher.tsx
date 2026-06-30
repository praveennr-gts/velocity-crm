"use client";

// Admin-only stub — no adminV4 accounts in Velocity. Returns null.
import type { BrokerWebsiteTheme } from "./theme";
import { defaultTheme } from "./theme";

interface AdminContextSwitcherProps {
	theme?: BrokerWebsiteTheme;
}

export default function AdminContextSwitcher({ theme: _theme = defaultTheme }: AdminContextSwitcherProps) {
	return null;
}
