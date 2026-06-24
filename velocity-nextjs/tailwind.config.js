import { nextui } from "@nextui-org/theme";
import colors from "tailwindcss/colors";

/** @type {import('tailwindcss').Config} */
module.exports = {
	content: [
		"./components/**/*.{js,ts,jsx,tsx,mdx}",
		"./app/**/*.{js,ts,jsx,tsx,mdx}",
		"./lib/**/*.{js,ts,jsx,tsx,mdx}",
		"./node_modules/@nextui-org/theme/dist/**/*.{js,ts,jsx,tsx}",
	],
	theme: {
		extend: {
			fontFamily: {
				sans: ["var(--font-sans)", "Open Sans", "sans-serif"],
				mono: ["var(--font-mono)"],
			},
			// ── CRM Design Tokens ─────────────────────────────────────────────
			// Exact values from our Velocity CRM (global.css + PR #26 tokens).
			// Use these in migrated modules for pixel-perfect consistency with
			// Dashboard / Contacts / Marketing.
			colors: {
				// Standard palette
				transparent: "transparent",
				current:     "currentColor",
				black:       colors.black,
				white:       colors.white,
				gray:        colors.gray,
				slate:       colors.slate,
				neutral:     colors.neutral,
				red:         colors.red,
				blue:        colors.blue,
				green:       colors.green,
				yellow:      colors.yellow,
				orange:      colors.orange,
				indigo:      colors.indigo,

				// Legacy app brand colors (kept for existing module compat)
				DarkNavyBlue:  "#000c5b",
				"light-blue":  "#91a1c1",
				WhiteSmoke:    "#f2f2f2",
				textGray:      "#707070",
				LightBlue2:    "#92a2c1",

				// ── Velocity CRM design tokens ──────────────────────────────
				// These mirror our CSS variables so Tailwind utilities and
				// inline styles speak the same design language.
				crm: {
					primary:     "#5a52e0",   // var(--primary)
					"primary-h": "#4a43c9",   // var(--primary-hover)
					gold:        "#FFCC33",   // var(--brand-gold)
					violet:      "#8b5cf6",   // var(--violet)
					indigo:      "#818cf8",   // var(--icon-indigo)
					danger:      "#ef4444",   // var(--danger)
					success:     "#22c55e",   // var(--success)
					warning:     "#f59e0b",   // var(--warning)
					// Backgrounds
					header:      "#eef1f6",   // page/table header bg
					row:         "#f9fafb",   // alternate table row
					// Borders
					border:      "#d5d9e2",   // default border
					"border-h":  "#a5b4fc",   // hovered border
					divider:     "#e5e7eb",   // table row divider
					// Text
					text:        "#334155",   // primary text (TXT)
					sub:         "#94a3b8",   // secondary text (TXTSUB)
					name:        "#1e293b",   // name/heading text (TXTNAME)
				},
			},
			// ── Exact font sizes used in our components ────────────────────
			fontSize: {
				"10":  ["10px",  { lineHeight: "1.4" }],
				"11":  ["11px",  { lineHeight: "1.4" }],
				"12":  ["12px",  { lineHeight: "1.5" }],
				"13":  ["13px",  { lineHeight: "1.5" }],
				"14":  ["14px",  { lineHeight: "1.5" }],
				"15":  ["15px",  { lineHeight: "1.5" }],
				"16":  ["16px",  { lineHeight: "1.5" }],
				"18":  ["18px",  { lineHeight: "1.4" }],
				"20":  ["20px",  { lineHeight: "1.3" }],
				"22":  ["22px",  { lineHeight: "1.3" }],
			},
			// ── Exact spacing values used in inline styles ─────────────────
			spacing: {
				"1.5": "6px",
				"2":   "8px",
				"2.5": "10px",
				"3":   "12px",
				"3.5": "14px",
				"4":   "16px",
				"5":   "20px",
				"6":   "24px",
				"7":   "28px",
				"8":   "32px",
				"10":  "40px",
				"12":  "48px",
			},
			borderRadius: {
				"sm":  "4px",
				"md":  "6px",
				"lg":  "8px",
				"xl":  "10px",
				"2xl": "12px",
			},
			boxShadow: {
				"crm-card":  "0 1px 3px rgba(0,0,0,.04)",
				"crm-modal": "0 20px 60px rgba(0,0,0,.2)",
				"crm-dd":    "0 8px 24px rgba(0,0,0,.12)",
			},
		},
	},
	darkMode: "class",
	plugins: [
		nextui({
			// Theme NextUI to match our CRM palette so existing NextUI
			// components in the app blend with our design system.
			themes: {
				light: {
					colors: {
						primary:   { DEFAULT: "#5a52e0", foreground: "#ffffff" },
						secondary: { DEFAULT: "#818cf8", foreground: "#ffffff" },
						danger:    { DEFAULT: "#ef4444", foreground: "#ffffff" },
						success:   { DEFAULT: "#22c55e", foreground: "#ffffff" },
						warning:   { DEFAULT: "#f59e0b", foreground: "#ffffff" },
					},
				},
			},
		}),
	],
};
