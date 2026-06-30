export interface BrokerWebsiteTheme {
	accent: string;
	accentRgb: string;

	pageBg: string;
	headerBg: string;
	headerBorderColor: string;

	leftTabBarBg: string;
	leftTabBarBorder: string;
	leftColumnDivider: string;
	leftTabActiveBg: string;
	leftTabActiveText: string;
	leftTabInactiveBg: string;
	leftTabInactiveText: string;
	leftTabHoverBg: string;
	leftTabHoverText: string;
	leftTabSeparator: string;
	leftTabActiveAccent: string;
	previewBg: string;
	previewText: string;
	previewDot1: string;
	previewDot2: string;
	previewDot3: string;

	rightColumnBg: string;
	rightTabBarBg: string;
	rightTabBarBorder: string;
	rightTabActiveBg: string;
	rightTabActiveText: string;
	rightTabActiveBorder: string;
	rightTabInactiveBg: string;
	rightTabInactiveText: string;
	rightTabInactiveBorder: string;
	rightTabHoverBg: string;
	rightTabHoverText: string;
	rightTabHoverBorder: string;
	contentLabelText: string;
	contentPanelBg: string;
	contentPanelBorder: string;
	contentPanelText: string;

	titleText: string;
	titleDivider: string;
	subtitleText: string;
	purchaseBg: string;
	purchaseHoverBg: string;
	purchaseText: string;
	purchaseBorder: string;

	logoFill1: string;
	logoFill2: string;
	logoFill3: string;
	logoFill4: string;

	modalOverlay: string;
	modalBg: string;
	modalRadius: number;
	modalShadow: string;
	modalHeaderBg: string;
	modalHeaderTitleColor: string;
	modalSubtitleColor: string;
	modalCloseColor: string;
	modalCloseHoverColor: string;
	modalCloseHoverBg: string;
	modalFooterBg: string;
	modalFooterBorder: string;

	formLabelColor: string;
	formInputBg: string;
	formInputBorder: string;
	formInputFocusBorder: string;
	formInputColor: string;
	formTextareaBg: string;

	btnPrimaryBg: string;
	btnPrimaryHoverBg: string;
	btnPrimaryColor: string;
	btnGhostBg: string;
	btnGhostBorder: string;
	btnGhostColor: string;
	btnGhostHoverBg: string;
	btnGhostHoverBorder: string;
	btnGhostHoverColor: string;
}

export const darkPurpleTheme: BrokerWebsiteTheme = {
	accent: "rgba(139,92,246,1)",
	accentRgb: "139,92,246",

	pageBg: "#0C0A14",
	headerBg: "linear-gradient(180deg, #12101C 0%, #0C0A14 100%)",
	headerBorderColor: "rgba(139,92,246,.08)",

	leftTabBarBg: "transparent",
	leftTabBarBorder: "rgba(255,255,255,.1)",
	leftColumnDivider: "rgba(255,255,255,.06)",
	leftTabActiveBg: "rgba(139,92,246,.18)",
	leftTabActiveText: "rgba(255,255,255,.85)",
	leftTabInactiveBg: "rgba(255,255,255,.04)",
	leftTabInactiveText: "rgba(255,255,255,.45)",
	leftTabHoverBg: "rgba(255,255,255,.08)",
	leftTabHoverText: "rgba(255,255,255,.65)",
	leftTabSeparator: "rgba(255,255,255,.1)",
	leftTabActiveAccent: "#F4BD58",
	previewBg: "rgba(255,255,255,.03)",
	previewText: "rgba(255,255,255,.35)",
	previewDot1: "rgba(139,92,246,.5)",
	previewDot2: "rgba(139,92,246,.35)",
	previewDot3: "rgba(139,92,246,.2)",

	rightColumnBg: "#1e1b2e",
	rightTabBarBg: "#252240",
	rightTabBarBorder: "rgba(139,92,246,.15)",
	rightTabActiveBg: "rgba(139,92,246,.12)",
	rightTabActiveText: "rgba(255,255,255,.95)",
	rightTabActiveBorder: "rgba(139,92,246,1)",
	rightTabInactiveBg: "transparent",
	rightTabInactiveText: "rgba(255,255,255,.4)",
	rightTabInactiveBorder: "transparent",
	rightTabHoverBg: "rgba(139,92,246,.06)",
	rightTabHoverText: "rgba(255,255,255,.65)",
	rightTabHoverBorder: "rgba(139,92,246,.4)",
	contentLabelText: "rgba(255,255,255,.35)",
	contentPanelBg: "rgba(255,255,255,.025)",
	contentPanelBorder: "rgba(255,255,255,.06)",
	contentPanelText: "rgba(255,255,255,.2)",

	titleText: "rgba(255,255,255,.9)",
	titleDivider: "rgba(139,92,246,.4)",
	subtitleText: "rgba(255,255,255,.5)",
	purchaseBg: "rgba(139,92,246,.75)",
	purchaseHoverBg: "rgba(139,92,246,.9)",
	purchaseText: "rgba(255,255,255,.9)",
	purchaseBorder: "rgba(139,92,246,.3)",

	logoFill1: "rgba(139,92,246,.75)",
	logoFill2: "rgba(99,60,200,.9)",
	logoFill3: "rgba(200,180,255,.45)",
	logoFill4: "rgba(168,130,255,.55)",

	modalOverlay: "rgba(0,0,0,.4)",
	modalBg: "#fff",
	modalRadius: 12,
	modalShadow: "0 20px 60px rgba(0,0,0,.2)",
	modalHeaderBg: "rgba(139,92,246,1)",
	modalHeaderTitleColor: "#fff",
	modalSubtitleColor: "rgba(255,255,255,.85)",
	modalCloseColor: "rgba(255,255,255,.85)",
	modalCloseHoverColor: "#fff",
	modalCloseHoverBg: "rgba(255,255,255,.15)",
	modalFooterBg: "#e6e9f0",
	modalFooterBorder: "#d4d4e8",

	formLabelColor: "#475569",
	formInputBg: "#fff",
	formInputBorder: "#e2e8f0",
	formInputFocusBorder: "#a5b4fc",
	formInputColor: "#334155",
	formTextareaBg: "#fff",

	btnPrimaryBg: "rgba(139,92,246,.75)",
	btnPrimaryHoverBg: "rgba(139,92,246,.9)",
	btnPrimaryColor: "#fff",
	btnGhostBg: "transparent",
	btnGhostBorder: "#e2e8f0",
	btnGhostColor: "#64748b",
	btnGhostHoverBg: "#f1f5f9",
	btnGhostHoverBorder: "#c7d2fe",
	btnGhostHoverColor: "#4338ca"
};

export const crmIndigoTheme: BrokerWebsiteTheme = {
	accent: "#5a52e0",
	accentRgb: "90,82,224",

	pageBg: "#0f1720",
	headerBg: "#2a3444",
	headerBorderColor: "rgba(255,255,255,.10)",

	leftTabBarBg: "#262626",
	leftTabBarBorder: "rgba(255,255,255,.15)",
	leftColumnDivider: "#2a3444",
	leftTabActiveBg: "#1a1a1a",
	leftTabActiveText: "#F4BD58",
	leftTabInactiveBg: "transparent",
	leftTabInactiveText: "rgba(255,255,255,.45)",
	leftTabHoverBg: "rgba(255,255,255,.04)",
	leftTabHoverText: "rgba(255,255,255,.7)",
	leftTabSeparator: "rgba(255,255,255,.15)",
	leftTabActiveAccent: "#F4BD58",
	previewBg: "rgba(255,255,255,.02)",
	previewText: "#64748b",
	previewDot1: "rgba(90,82,224,.5)",
	previewDot2: "rgba(90,82,224,.35)",
	previewDot3: "rgba(90,82,224,.2)",

	rightColumnBg: "#ffffff",
	rightTabBarBg: "#eef1f6",
	rightTabBarBorder: "#e8eaef",
	rightTabActiveBg: "transparent",
	rightTabActiveText: "#5a52e0",
	rightTabActiveBorder: "#5a52e0",
	rightTabInactiveBg: "transparent",
	rightTabInactiveText: "#94a3b8",
	rightTabInactiveBorder: "transparent",
	rightTabHoverBg: "transparent",
	rightTabHoverText: "#5a52e0",
	rightTabHoverBorder: "rgba(90,82,224,.4)",
	contentLabelText: "#475569",
	contentPanelBg: "#f9fafb",
	contentPanelBorder: "#e2e8f0",
	contentPanelText: "#64748b",

	titleText: "#e2e8f0",
	titleDivider: "rgba(90,82,224,.4)",
	subtitleText: "#8899aa",
	purchaseBg: "#5a52e0",
	purchaseHoverBg: "#6c63f0",
	purchaseText: "#ffffff",
	purchaseBorder: "rgba(90,82,224,.4)",

	logoFill1: "rgba(90,82,224,.75)",
	logoFill2: "rgba(129,140,248,.8)",
	logoFill3: "rgba(165,180,252,.45)",
	logoFill4: "rgba(199,210,254,.4)",

	modalOverlay: "rgba(0,0,0,.4)",
	modalBg: "#fff",
	modalRadius: 12,
	modalShadow: "0 20px 60px rgba(0,0,0,.2)",
	modalHeaderBg: "#5a52e0",
	modalHeaderTitleColor: "#fff",
	modalSubtitleColor: "rgba(255,255,255,.85)",
	modalCloseColor: "rgba(255,255,255,.85)",
	modalCloseHoverColor: "#fff",
	modalCloseHoverBg: "rgba(255,255,255,.15)",
	modalFooterBg: "#e6e9f0",
	modalFooterBorder: "#d4d4e8",

	formLabelColor: "#475569",
	formInputBg: "#fff",
	formInputBorder: "#d4d4e8",
	formInputFocusBorder: "#a5b4fc",
	formInputColor: "#334155",
	formTextareaBg: "#fff",

	btnPrimaryBg: "#5a52e0",
	btnPrimaryHoverBg: "#4f46e5",
	btnPrimaryColor: "#fff",
	btnGhostBg: "transparent",
	btnGhostBorder: "#e2e8f0",
	btnGhostColor: "#64748b",
	btnGhostHoverBg: "#f1f5f9",
	btnGhostHoverBorder: "#c7d2fe",
	btnGhostHoverColor: "#4338ca"
};

export const defaultTheme = crmIndigoTheme;
