"use client";

import React, {
	useState, useEffect, useRef
} from "react";
function XIcon({ size = 14 }: { size?: number }) {
	return (
		<svg width={size} height={size} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
			<line x1="2" y1="2" x2="12" y2="12" /><line x1="12" y1="2" x2="2" y2="12" />
		</svg>
	);
}
import { defaultTheme } from "../theme";
import type { BrokerWebsiteTheme } from "../theme";
import LoadingSpinner from "../loading-spinner";
import Toast from "../toast";
import { ModalButtonPrimary } from "../modal";
import { LightTooltipWrapper as TooltipWrapper } from "../tooltip-light";
import { vWebsiteStudioApi } from "@/lib/crm/client";

interface SeoProps {
	theme?: BrokerWebsiteTheme;
}

const SECTIONS: Array<{ heading: string; idPrefix: string }> = [
	{
		heading: "Home Page", idPrefix: "HomePage"
	},
	{
		heading: "Search Results Page", idPrefix: "SearchResultsPage"
	},
	{
		heading: "Listing Detail Page", idPrefix: "ListingDetailsPage"
	},
	{
		heading: "Agent Results Page", idPrefix: "AgentResultsPage"
	},
	{
		heading: "Agent Profile Page", idPrefix: "AgentProfilePage"
	},
	{
		heading: "Office Results Page", idPrefix: "OfficeResultsPage"
	},
	{
		heading: "Office Profile Page", idPrefix: "OfficeProfilePage"
	}
];

const sectionHeading: React.CSSProperties = {
	fontSize: 13,
	fontWeight: 700,
	color: "#475569",
	textTransform: "uppercase",
	letterSpacing: ".5px",
	paddingBottom: 6,
	marginBottom: 10,
	marginTop: 0,
	borderBottom: "2px solid #e2e8f0"
};

const fieldLabel: React.CSSProperties = {
	display: "block",
	fontSize: 12,
	fontWeight: 600,
	color: "#475569",
	marginBottom: 4
};

function iconButtonStyle(hasScrollbar: boolean): React.CSSProperties {
	return {
		position: "absolute",
		top: 6,
		right: hasScrollbar ? 20 : 6,
		width: 22,
		height: 22,
		display: "inline-flex",
		alignItems: "center",
		justifyContent: "center",
		border: "none",
		background: "transparent",
		color: "#94a3b8",
		cursor: "pointer",
		borderRadius: 4,
		transition: "right .15s, background .15s, color .15s"
	};
}

function iconButtonHoverOut(e: React.MouseEvent<HTMLButtonElement>) {
	e.currentTarget.style.background = "transparent";
	e.currentTarget.style.color = "#94a3b8";
}

function SeoField({
	id,
	label,
	value,
	defaultValue,
	onChange,
	theme
}: {
	id: string;
	label: string;
	value: string;
	defaultValue: string;
	onChange: (next: string) => void;
	theme: BrokerWebsiteTheme;
}) {
	const t = theme;
	const isCustomized = value !== "" && value !== defaultValue;
	const displayValue = value !== "" ? value : defaultValue;
	const [focused, setFocused] = useState(false);
	const [hasScrollbar, setHasScrollbar] = useState(false);
	const textareaRef = useRef<HTMLTextAreaElement | null>(null);

	useEffect(() => {
		const el = textareaRef.current;
		if (!el) {
			return;
		}
		const update = () => setHasScrollbar(el.scrollHeight > el.clientHeight);
		update();
		const ro = new ResizeObserver(update);
		ro.observe(el);
		return () => ro.disconnect();
	}, [displayValue]);

	const borderColor = focused
		? t.formInputFocusBorder
		: isCustomized
			? t.accent
			: t.formInputBorder;

	return (
		<div style={{
			position: "relative", marginBottom: 12
		}}>
			<label htmlFor={id} style={fieldLabel}>{label}</label>
			<div style={{ position: "relative" }}>
				<textarea
					id={id}
					ref={textareaRef}
					value={displayValue}
					onChange={e => onChange(e.target.value)}
					onFocus={() => setFocused(true)}
					onBlur={() => setFocused(false)}
					rows={4}
					style={{
						width: "100%",
						padding: "8px 32px 8px 12px",
						borderRadius: 6,
						border: `1px solid ${borderColor}`,
						fontSize: 13,
						color: t.formInputColor,
						background: t.formInputBg,
						outline: "none",
						resize: "vertical",
						minHeight: 90,
						transition: "border-color .15s",
						fontFamily: "inherit"
					}}
				/>
				{isCustomized && (
					<TooltipWrapper text="Restore default">
						<button
							type="button"
							onClick={() => onChange("")}
							style={iconButtonStyle(hasScrollbar)}
							onMouseEnter={(e) => {
								e.currentTarget.style.background = "#fee2e2";
								e.currentTarget.style.color = "#dc2626";
							}}
							onMouseLeave={iconButtonHoverOut}
						>
							<XIcon size={14} />
						</button>
					</TooltipWrapper>
				)}
			</div>
		</div>
	);
}

function capitalizeFirst(str: string): string {
	if (!str) return str;
	return str.charAt(0).toUpperCase() + str.slice(1);
}

export default function Seo({ theme = defaultTheme }: SeoProps) {
	const t = theme;

	const [values, setValues] = useState<Record<string, string>>({});
	const [defaults, setDefaults] = useState<Record<string, string>>({});
	const [initialValues, setInitialValues] = useState<Record<string, string>>({});
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
	const fetchedRef = useRef(false);

	const isDirty = !loading && Object.keys(values).some(k => values[k] !== (initialValues[k] ?? ""));

	useEffect(() => {
		if (fetchedRef.current) {
			return;
		}
		fetchedRef.current = true;

		const fetchSeo = async () => {
			try {
				const data = await vWebsiteStudioApi.getBrokerSeo() as any;
				// Keys arrive as camelCase from .NET — capitalize first char to match SECTIONS-generated PascalCase keys
				const rawDefault = data?.data?.defaultSEO ?? {};
				const rawCustom = data?.data?.customSEO ?? {};
				const defaultSEO: Record<string, string> = {};
				for (const k of Object.keys(rawDefault)) {
					defaultSEO[capitalizeFirst(k)] = rawDefault[k] ?? "";
				}
				const customSEO: Record<string, string> = {};
				for (const k of Object.keys(rawCustom)) {
					customSEO[capitalizeFirst(k)] = rawCustom[k] ?? "";
				}
				const initial: Record<string, string> = {};
				for (const section of SECTIONS) {
					const titleKey = `${section.idPrefix}PageMetaTitle`;
					const descKey = `${section.idPrefix}PageMetaDescription`;
					initial[titleKey] = customSEO[titleKey] ?? "";
					initial[descKey] = customSEO[descKey] ?? "";
				}
				setDefaults(defaultSEO);
				setValues(initial);
				setInitialValues(initial);
			}
			finally {
				setLoading(false);
			}
		};
		fetchSeo();
	}, []);

	const handleChange = (id: string, next: string) => {
		setValues((prev) => {
			return {
				...prev, [id]: next
			};
		});
	};

	const handleSave = async () => {
		if (saving || !isDirty) {
			return;
		}
		setSaving(true);
		try {
			const cleaned: Record<string, string> = {};
			for (const key of Object.keys(values)) {
				const trimmed = (values[key] ?? "").trim();
				const defaultTrimmed = (defaults[key] ?? "").trim();
				cleaned[key] = trimmed === "" || trimmed === defaultTrimmed ? "" : trimmed;
			}

			const data = await vWebsiteStudioApi.saveBrokerSeo(cleaned) as any;
			if (data?.status) {
				setValues(cleaned);
				setInitialValues(cleaned);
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
		return <LoadingSpinner theme={t} text="Loading SEO settings..." />;
	}

	return (
		<div style={{
			paddingTop: 32, paddingLeft: 28, paddingRight: 28
		}}>
			{SECTIONS.map((section, idx) => {
				const titleKey = `${section.idPrefix}PageMetaTitle`;
				const descKey = `${section.idPrefix}PageMetaDescription`;
				return (
					<div key={section.idPrefix} style={{ marginTop: idx === 0 ? 0 : 16 }}>
						<h3 style={sectionHeading}>{section.heading}</h3>
						<div style={{
							display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20
						}}>
							<SeoField
								id={titleKey}
								label="Page Meta Title"
								value={values[titleKey] ?? ""}
								defaultValue={defaults[titleKey] ?? ""}
								onChange={next => handleChange(titleKey, next)}
								theme={t}
							/>
							<SeoField
								id={descKey}
								label="Page Meta Description"
								value={values[descKey] ?? ""}
								defaultValue={defaults[descKey] ?? ""}
								onChange={next => handleChange(descKey, next)}
								theme={t}
							/>
						</div>
					</div>
				);
			})}

			<div style={{
				marginTop: 32,
				paddingTop: 20,
				borderTop: "1px solid #e2e8f0",
				display: "flex",
				justifyContent: "center"
			}}>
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
