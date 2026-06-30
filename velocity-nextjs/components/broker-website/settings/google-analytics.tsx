"use client";

import React, {
	useState, useEffect, useRef
} from "react";
import { defaultTheme } from "../theme";
import type { BrokerWebsiteTheme } from "../theme";
import LoadingSpinner from "../loading-spinner";
import Toast from "../toast";
import { ModalButtonPrimary } from "../modal";
import { vWebsiteStudioApi } from "@/lib/crm/client";

interface GoogleAnalyticsProps {
	theme?: BrokerWebsiteTheme;
}

const sectionHeading: React.CSSProperties = {
	fontSize: 13,
	fontWeight: 700,
	color: "#475569",
	textTransform: "uppercase",
	letterSpacing: ".5px",
	paddingBottom: 8,
	marginBottom: 14,
	borderBottom: "2px solid #e2e8f0"
};

const paragraphStyle: React.CSSProperties = {
	fontSize: 13,
	lineHeight: 1.6,
	color: "#475569",
	marginBottom: 24
};

function inputStyle(t: BrokerWebsiteTheme): React.CSSProperties {
	return {
		width: "100%",
		maxWidth: 420,
		padding: "8px 12px",
		borderRadius: 6,
		border: `1px solid ${t.formInputBorder}`,
		fontSize: 13,
		color: t.formInputColor,
		background: t.formInputBg,
		outline: "none",
		transition: "border-color .15s",
		textAlign: "center"
	};
}

export default function GoogleAnalytics({ theme = defaultTheme }: GoogleAnalyticsProps) {
	const t = theme;

	const [tagId, setTagId] = useState("");
	const [initialTagId, setInitialTagId] = useState("");
	const [tagManagerId, setTagManagerId] = useState("");
	const [initialTagManagerId, setInitialTagManagerId] = useState("");
	// Held internally so every save includes all 3 fields
	const [mapsApiKey, setMapsApiKey] = useState("");
	const [loading, setLoading] = useState(true);
	const [savingGa, setSavingGa] = useState(false);
	const [savingGtm, setSavingGtm] = useState(false);
	const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
	const fetchedRef = useRef(false);

	const isGaDirty = !loading && tagId !== initialTagId;
	const isGtmDirty = !loading && tagManagerId !== initialTagManagerId;

	useEffect(() => {
		if (fetchedRef.current) {
			return;
		}
		fetchedRef.current = true;

		const fetchAll = async () => {
			try {
				const data = await vWebsiteStudioApi.getBrokerGoogle() as any;
				const google = data?.data?.google ?? {};
				const gaValue = google.googleAnalyticsTagId ?? "";
				const gtmValue = google.googleTagManagerId ?? "";
				const mapsValue = google.googleMapsAPIKey ?? "";
				setTagId(gaValue);
				setInitialTagId(gaValue);
				setTagManagerId(gtmValue);
				setInitialTagManagerId(gtmValue);
				setMapsApiKey(mapsValue);
			}
			finally {
				setLoading(false);
			}
		};
		fetchAll();
	}, []);

	const handleSaveGa = async () => {
		if (savingGa || !isGaDirty) {
			return;
		}
		setSavingGa(true);
		try {
			const data = await vWebsiteStudioApi.saveBrokerGoogle({
				googleAnalyticsTagId: tagId,
				googleTagManagerId: tagManagerId,
				googleMapsAPIKey: mapsApiKey
			}) as any;
			if (data?.status) {
				setInitialTagId(tagId);
				setToast({
					message: "Settings updated!", type: "success"
				});
			}
			else {
				setToast({
					message: "Failed to update settings!", type: "error"
				});
			}
		}
		catch {
			setToast({
				message: "Failed to update settings!", type: "error"
			});
		}
		finally {
			setSavingGa(false);
		}
	};

	const handleSaveGtm = async () => {
		if (savingGtm || !isGtmDirty) {
			return;
		}
		setSavingGtm(true);
		try {
			const data = await vWebsiteStudioApi.saveBrokerGoogle({
				googleAnalyticsTagId: tagId,
				googleTagManagerId: tagManagerId,
				googleMapsAPIKey: mapsApiKey
			}) as any;
			if (data?.status) {
				setInitialTagManagerId(tagManagerId);
				setToast({
					message: "Settings updated!", type: "success"
				});
			}
			else {
				setToast({
					message: "Failed to update settings!", type: "error"
				});
			}
		}
		catch {
			setToast({
				message: "Failed to update settings!", type: "error"
			});
		}
		finally {
			setSavingGtm(false);
		}
	};

	if (loading) {
		return <LoadingSpinner theme={t} text="Loading Google Analytics settings..." />;
	}

	return (
		<div style={{
			maxWidth: 760, margin: "0 auto", paddingTop: 48
		}}>
			{/* Section 1: Google Analytics */}
			<h3 style={sectionHeading}>Google Analytics</h3>
			<p style={paragraphStyle}>
				Google Analytics is an optional program used to track website user activity and provide SEO statistics including how your site is performing in organic search.
				Google Analytics tags are installed on your website and there is no charge to activate the service or use the program.
				Google Terms &amp; Conditions require a Google Analytics Tag ID to activate the service.{" "}
				<a
					href="https://support.google.com/analytics/answer/9304153?hl=en"
					target="_blank"
					rel="noreferrer"
					style={{
						color: t.accent, textDecoration: "underline"
					}}
				>
					Click here
				</a>{" "}
				for instructions on how to create a Tag ID.
			</p>

			<div style={{
				textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 16
			}}>
				<div style={{
					display: "flex", alignItems: "center", justifyContent: "center", gap: 12
				}}>
					<img src="/assets/analytics1.png" alt="Google Analytics" style={{
						maxHeight: 60, width: "auto"
					}} />
					<img src="/assets/analytics.png" alt="Google Analytics" style={{
						maxHeight: 60, width: "auto"
					}} />
				</div>
				<input
					id="GoogleAnalyticsTagId"
					type="text"
					value={tagId}
					onChange={e => setTagId(e.target.value)}
					placeholder="Google Analytics Tag ID"
					style={inputStyle(t)}
					onFocus={(e) => {
						e.currentTarget.style.borderColor = t.formInputFocusBorder;
					}}
					onBlur={(e) => {
						e.currentTarget.style.borderColor = t.formInputBorder;
					}}
				/>
				<ModalButtonPrimary
					onClick={handleSaveGa}
					disabled={!isGaDirty || savingGa}
					theme={t}
				>
					{savingGa ? "SAVING..." : "SAVE"}
				</ModalButtonPrimary>
			</div>

			{/* Section 2: Google Tag Manager */}
			<h3 style={{
				...sectionHeading, marginTop: 56
			}}>GOOGLE TAG MANAGER</h3>
			<p style={paragraphStyle}>
				Google Tag Manager is a tag management system that lets you configure and deploy tags on your website or mobile app, from an easy-to-use web interface.
				You can use Tag Manager to optimize your tag deployment, troubleshoot configuration errors, and modify tags that are already deployed.
				Google Terms &amp; Conditions require a Google Tag Manager ID to activate the service. Click here for instructions on how to create a Tag Manager ID.
			</p>

			<div style={{
				textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 16
			}}>
				<img src="/assets/gtm.png" alt="Google Tag Manager" style={{
					maxWidth: 180, height: "auto"
				}} />
				<input
					id="GoogleTagManagerId"
					type="text"
					value={tagManagerId}
					onChange={e => setTagManagerId(e.target.value)}
					placeholder="Google Tag Manager ID"
					style={inputStyle(t)}
					onFocus={(e) => {
						e.currentTarget.style.borderColor = t.formInputFocusBorder;
					}}
					onBlur={(e) => {
						e.currentTarget.style.borderColor = t.formInputBorder;
					}}
				/>
				<ModalButtonPrimary
					onClick={handleSaveGtm}
					disabled={!isGtmDirty || savingGtm}
					theme={t}
				>
					{savingGtm ? "SAVING..." : "SAVE"}
				</ModalButtonPrimary>
			</div>

			{toast && (
				<Toast
					message={toast.message}
					type={toast.type}
					onDone={() => setToast(null)}
				/>
			)}
		</div>
	);
}
