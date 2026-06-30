"use client";

// Admin-only stub — no adminV4 accounts in Velocity. Returns null.
import type { BrokerWebsiteTheme } from "./theme";
import { defaultTheme } from "./theme";

interface AdminContextPickerProps {
	theme?: BrokerWebsiteTheme;
}

export default function AdminContextPicker({ theme: _theme = defaultTheme }: AdminContextPickerProps) {
	return null;
}
