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

interface GoogleMapsProps {
	theme?: BrokerWebsiteTheme;
}

export default function GoogleMaps({ theme = defaultTheme }: GoogleMapsProps) {
	const t = theme;

	const [apiKey, setApiKey] = useState("");
	const [initialApiKey, setInitialApiKey] = useState("");
	// Held internally so every save includes all 3 fields
	const [gaTagId, setGaTagId] = useState("");
	const [gtmTagId, setGtmTagId] = useState("");
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
	const fetchedRef = useRef(false);

	const isDirty = !loading && apiKey !== initialApiKey;

	useEffect(() => {
		if (fetchedRef.current) {
			return;
		}
		fetchedRef.current = true;

		const fetchSettings = async () => {
			try {
				const data = await vWebsiteStudioApi.getBrokerGoogle() as any;
				const google = data?.data?.google ?? {};
				const mapsValue = google.googleMapsAPIKey ?? "";
				setApiKey(mapsValue);
				setInitialApiKey(mapsValue);
				setGaTagId(google.googleAnalyticsTagId ?? "");
				setGtmTagId(google.googleTagManagerId ?? "");
			}
			finally {
				setLoading(false);
			}
		};
		fetchSettings();
	}, []);

	const handleSave = async () => {
		if (saving || !isDirty) {
			return;
		}
		setSaving(true);
		try {
			const data = await vWebsiteStudioApi.saveBrokerGoogle({
				googleAnalyticsTagId: gaTagId,
				googleTagManagerId: gtmTagId,
				googleMapsAPIKey: apiKey
			}) as any;
			if (data?.status) {
				setInitialApiKey(apiKey);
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
			setSaving(false);
		}
	};

	if (loading) {
		return <LoadingSpinner theme={t} text="Loading Google Maps settings..." />;
	}

	const paragraphStyle: React.CSSProperties = {
		fontSize: 13,
		lineHeight: 1.6,
		color: "#475569",
		marginBottom: 14
	};

	return (
		<div style={{
			maxWidth: 760, margin: "0 auto", paddingTop: 48
		}}>
			<p style={paragraphStyle}>
				Google Maps are displayed throughout your website enhancing search and user experience, including your Search Results Page and Listing Details Page.
				Upon Purchase, a Pre-Launch Website is instantly created including fully functional Google Maps, enabling you to customize your new site and prepare for launch.
			</p>
			<p style={{
				...paragraphStyle, marginBottom: 24
			}}>
				Google Terms &amp; Conditions require that a Google Maps API Key is acquired to activate Google Maps on your Public Website.
				Prior to launch your API Key needs to be entered in the field below in order for Google Maps to be activated upon the launch of your website to the public using your Production Domain.{" "}
				<a
					href="https://developers.google.com/maps/get-started/"
					target="_blank"
					rel="noreferrer"
					style={{
						color: t.accent, textDecoration: "underline"
					}}
				>
					Click here
				</a>{" "}
				for Instructions on how to create an API Key.
			</p>

			<div style={{
				textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 16
			}}>
				<img
					src="/assets/maps.png"
					alt="Google Maps"
					style={{
						maxWidth: 180, height: "auto"
					}}
				/>
				<input
					id="GoogleMapsApiKey"
					type="text"
					value={apiKey}
					onChange={e => setApiKey(e.target.value)}
					placeholder="Enter Google Maps API Key"
					style={{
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
					}}
					onFocus={(e) => {
						e.currentTarget.style.borderColor = t.formInputFocusBorder;
					}}
					onBlur={(e) => {
						e.currentTarget.style.borderColor = t.formInputBorder;
					}}
				/>
				<ModalButtonPrimary
					onClick={handleSave}
					disabled={!isDirty || saving}
					theme={t}
				>
					{saving ? "SAVING..." : "SAVE"}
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
