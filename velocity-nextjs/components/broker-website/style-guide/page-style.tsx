"use client";

import React, {
	useCallback, useEffect, useMemo, useRef, useState
} from "react";
import {
	useAppDispatch, useAppSelector
} from "@/store/hooks";
import { brokerWebsiteActions } from "@/store/slices/BrokerWebsite/BrokerWebsiteState";
import { homepageBuilderContentActions } from "@/store/slices/BrokerWebsite/HomepageBuilderContentState";
import { deserializeTemplate } from "@/components/homepage-builder/serializer";
import Dropdown from "@/components/dropdown";
import type { BrokerWebsiteTheme } from "../theme";
import { defaultTheme } from "../theme";
import LoadingSpinner from "../loading-spinner";
import Toast from "../toast";
import { LightTooltipWrapper } from "../tooltip-light";
import { vWebsiteStudioApi } from "@/lib/crm/client";
import PageTypeTabs, { PAGE_TYPES } from "./page-type-tabs";
import {
	PAGE_TYPE_AVAILABLE_KEYS, STYLE_CATEGORIES, StyleCategoryItem, STYLE_KEY_DEFAULTS, STYLE_KEY_LEGACY_ALIASES, migrateLegacyStyleKeys
} from "./page-style-config";

interface PageStyleProps {
	theme?: BrokerWebsiteTheme;
}

// Frozen wire contract — see memory/reference_homepage_designer_contracts.md.
// Page Style stores CSS variable references; the FE website resolves them against the active template's Style Guide.
const COLOR_VAR_KEYS: { value: string; label: string; templateColorIndex: number | null }[] = [
	{
		value: "var(--style-color-0)", label: "Primary Color", templateColorIndex: 0
	},
	{
		value: "var(--style-color-1)", label: "Secondary Color", templateColorIndex: 1
	},
	{
		value: "var(--style-color-2)", label: "Tertiary Color", templateColorIndex: 2
	},
	{
		value: "var(--style-color-3)", label: "Accent Color", templateColorIndex: 3
	},
	{
		value: "#ffffff", label: "White", templateColorIndex: null
	}
];

const FONT_VAR_KEYS: { value: string; label: string; templateFontField: "PrimaryFont" | "SecondaryFont" }[] = [
	{
		value: "var(--font-dynamic-primary-font)", label: "Primary Font", templateFontField: "PrimaryFont"
	},
	{
		value: "var(--font-dynamic-title-font)", label: "Titles Font", templateFontField: "SecondaryFont"
	}
];

function shallowEqual(a: Record<string, string>, b: Record<string, string>): boolean {
	const aKeys = Object.keys(a);
	const bKeys = Object.keys(b);
	if (aKeys.length !== bKeys.length) {
		return false;
	}
	for (const key of aKeys) {
		if (a[key] !== b[key]) {
			return false;
		}
	}
	return true;
}

export default function PageStyle({ theme = defaultTheme }: PageStyleProps) {
	const t = theme;
	const dispatch = useAppDispatch();

	const styleSection = useAppSelector(s => s.brokerWebsite.styleSection);
	const styleSectionLoaded = useAppSelector(s => s.brokerWebsite.styleSectionLoaded);
	const activePageType = useAppSelector(s => s.brokerWebsite.activePageType);
	const templates = useAppSelector(s => s.brokerWebsite.templates);
	const activeTemplate = useMemo(
		() => templates.find(tpl => tpl.IsCurrentTemplate && tpl.UserTheme) ?? null,
		[templates]
	);

	const [draft, setDraft] = useState<Record<string, string>>({});
	const [loading, setLoading] = useState(!styleSectionLoaded);
	const [saving, setSaving] = useState(false);
	const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

	const fetchedRef = useRef(false);

	const templateColors = activeTemplate?.Colors ?? ["#5a52e0", "#9b95ec", "#cdc9f5", "#f5f3ff"];
	const primaryFontName = activeTemplate?.Fonts?.PrimaryFont || "Default";
	const secondaryFontName = activeTemplate?.Fonts?.SecondaryFont || "Default";

	const colorOptions = useMemo(() => COLOR_VAR_KEYS.map((opt) => {
		const swatch = opt.templateColorIndex === null ? "#ffffff" : (templateColors[opt.templateColorIndex] || "#94a3b8");
		return {
			value: opt.value,
			label: opt.label,
			leading: (
				<span
					style={{
						display: "inline-block",
						width: 14,
						height: 14,
						borderRadius: 3,
						background: swatch,
						border: "1px solid #d4d4e8"
					}}
				/>
			)
		};
	}), [templateColors]);

	const fontOptions = useMemo(() => FONT_VAR_KEYS.map((opt) => {
		return {
			value: opt.value,
			label: `${opt.label} (${opt.templateFontField === "PrimaryFont" ? primaryFontName : secondaryFontName})`
		};
	}), [primaryFontName, secondaryFontName]);

	const fetchStyleSection = useCallback(async () => {
		try {
			setLoading(true);
			const data = await vWebsiteStudioApi.getBrokerStyleSection() as any;
			if (data?.status) {
				const styleSectionJson = data?.data?.styleSection?.styleSectionJson;
				let parsed: Record<string, string> = {};
				if (styleSectionJson) {
					try {
						parsed = JSON.parse(styleSectionJson);
					}
					catch {
						parsed = {};
					}
				}
				const migrated = migrateLegacyStyleKeys(parsed);
				dispatch(brokerWebsiteActions.setStyleSection(migrated));
				setDraft(migrated);
			}
		}
		catch (error) {
			console.error("Failed to fetch style section:", error);
		}
		finally {
			setLoading(false);
		}
	}, [dispatch]);

	useEffect(() => {
		if (fetchedRef.current) {
			return;
		}
		fetchedRef.current = true;
		if (styleSectionLoaded && styleSection) {
			setDraft(styleSection);
			setLoading(false);
			return;
		}
		fetchStyleSection();
	}, [styleSectionLoaded, styleSection, fetchStyleSection]);

	const isDirty = useMemo(() => {
		if (!styleSection) {
			return Object.keys(draft).length > 0;
		}
		return !shallowEqual(draft, styleSection);
	}, [draft, styleSection]);

	// Push live preview overrides whenever the draft changes, so the iframe re-fetches with pending values.
	useEffect(() => {
		if (!styleSectionLoaded) {
			return;
		}
		if (!isDirty) {
			dispatch(brokerWebsiteActions.clearLivePageStyle());
			return;
		}
		dispatch(brokerWebsiteActions.setLivePageStyle(draft));
	}, [draft, isDirty, styleSectionLoaded, dispatch]);

	useEffect(() => () => {
		dispatch(brokerWebsiteActions.clearLivePageStyle());
	}, [dispatch]);

	const setFieldValue = (key: string, value: string) => {
		setDraft((prev) => {
			const next = {
				...prev, [key]: value
			};
			const legacyAlias = STYLE_KEY_LEGACY_ALIASES[key];
			if (legacyAlias) {
				next[legacyAlias] = value;
			}
			return next;
		});
	};

	const handleSave = async () => {
		if (!isDirty) {
			return;
		}
		setSaving(true);
		try {
			const data = await vWebsiteStudioApi.saveBrokerStyleSection(JSON.stringify(draft)) as any;
			if (data?.status) {
				dispatch(brokerWebsiteActions.setStyleSection(draft));
				dispatch(brokerWebsiteActions.clearLivePageStyle());
				dispatch(brokerWebsiteActions.bumpPreviewVersion());
				setToast({
					message: "Page style saved", type: "success"
				});
				return;
			}
			setToast({
				message: "Failed to save page style", type: "error"
			});
		}
		catch {
			setToast({
				message: "Failed to save page style", type: "error"
			});
		}
		finally {
			setSaving(false);
		}
	};

	const handleReset = () => {
		setDraft(styleSection ?? {});
	};

	const availableKeys = PAGE_TYPE_AVAILABLE_KEYS[activePageType] ?? [];
	const visibleCategories = useMemo(() => STYLE_CATEGORIES
		.map((category) => {
			return {
				...category,
				items: category.items.filter(item => availableKeys.includes(item.dataKey))
			};
		})
		.filter(category => category.items.length > 0), [availableKeys]);

	const builderPills: { id: "homepage" | "header" | "footer"; label: string }[] = [
		{
			id: "homepage", label: "Homepage"
		},
		{
			id: "header", label: "Header"
		},
		{
			id: "footer", label: "Footer"
		}
	];

	const handleBuilderPillClick = async (target: "homepage" | "header" | "footer") => {
		if (!activeTemplate) {
			setToast({
				message: "No active template to edit", type: "error"
			});
			return;
		}
		try {
			const data = await vWebsiteStudioApi.getBrokerHomepageTemplateById(activeTemplate.TemplateId) as any;
			if (!data?.status || !data?.data) {
				setToast({
					message: "Failed to load template", type: "error"
				});
				return;
			}
			const deserialized = deserializeTemplate(data.data);
			if (!deserialized) {
				setToast({
					message: "Template Sections JSON is invalid", type: "error"
				});
				return;
			}
			dispatch(homepageBuilderContentActions.loadFromTemplate(deserialized));
			if (target === "header") {
				dispatch(homepageBuilderContentActions.setEditingModule(deserialized.sections.header.uuid));
			}
			else if (target === "footer") {
				dispatch(homepageBuilderContentActions.setEditingModule(deserialized.sections.footer.uuid));
			}
		}
		catch {
			setToast({
				message: "Failed to load template", type: "error"
			});
		}
	};

	const fieldHoverProps = (dataKey: string) => {
		return {
			onMouseEnter: () => dispatch(brokerWebsiteActions.setHoveredStyleKey(dataKey)),
			onMouseLeave: () => dispatch(brokerWebsiteActions.setHoveredStyleKey(null))
		};
	};

	const tooltipForKey = (dataKey: string): string => {
		const sharingPages = PAGE_TYPES.filter(p =>
			p.id !== activePageType
			&& p.id !== "homepage"
			&& (PAGE_TYPE_AVAILABLE_KEYS[p.id] ?? []).includes(dataKey)
		).map(p => p.label);
		if (sharingPages.length === 0) {
			return "Applies only to this page";
		}
		return `Also affects: ${sharingPages.join(", ")}`;
	};

	const renderFieldLabel = (item: StyleCategoryItem) => (
		<LightTooltipWrapper text={tooltipForKey(item.dataKey)}>
			<label
				style={{
					fontSize: 11,
					fontWeight: 600,
					color: "#64748b",
					textTransform: "uppercase",
					letterSpacing: ".04em",
					cursor: "help",
					alignSelf: "flex-start"
				}}
			>
				{item.label}
			</label>
		</LightTooltipWrapper>
	);

	const renderColorField = (item: StyleCategoryItem) => {
		const value = draft[item.dataKey] || STYLE_KEY_DEFAULTS[item.dataKey] || COLOR_VAR_KEYS[0].value;
		const matchingOption = colorOptions.find(o => o.value === value) ?? colorOptions[0];
		return (
			<div
				key={item.dataKey}
				style={{
					display: "flex", flexDirection: "column", gap: 6
				}}
				{...fieldHoverProps(item.dataKey)}
			>
				{renderFieldLabel(item)}
				<Dropdown
					label={matchingOption.label}
					options={colorOptions}
					value={value}
					onChange={next => setFieldValue(item.dataKey, next)}
					variant="light"
					height={36}
				/>
			</div>
		);
	};

	const renderSelectField = (item: StyleCategoryItem) => {
		if (!item.options || item.options.length === 0) {
			return null;
		}
		const value = draft[item.dataKey] || item.options[0].value;
		const matchingOption = item.options.find(o => o.value === value);
		return (
			<div
				key={item.dataKey}
				style={{
					display: "flex", flexDirection: "column", gap: 6
				}}
				{...fieldHoverProps(item.dataKey)}
			>
				{renderFieldLabel(item)}
				<Dropdown
					label={matchingOption?.label || item.options[0].label}
					options={item.options.map((o) => {
						return {
							value: o.value, label: o.label
						};
					})}
					value={value}
					onChange={next => setFieldValue(item.dataKey, next)}
					variant="light"
					height={36}
				/>
			</div>
		);
	};

	const renderFontField = (item: StyleCategoryItem) => {
		const value = draft[item.dataKey] || STYLE_KEY_DEFAULTS[item.dataKey] || FONT_VAR_KEYS[0].value;
		const matchingOption = fontOptions.find(o => o.value === value) ?? fontOptions[0];
		return (
			<div
				key={item.dataKey}
				style={{
					display: "flex", flexDirection: "column", gap: 6
				}}
				{...fieldHoverProps(item.dataKey)}
			>
				{renderFieldLabel(item)}
				<Dropdown
					label={matchingOption.label}
					options={fontOptions}
					value={value}
					onChange={next => setFieldValue(item.dataKey, next)}
					variant="light"
					height={36}
				/>
			</div>
		);
	};

	const renderHomepageSimpleRow = () => (
		<div style={{
			display: "flex", flexDirection: "column", gap: 10, padding: "4px 0"
		}}>
			<div style={{
				display: "flex", gap: 8, flexWrap: "wrap"
			}}>
				{builderPills.map(pill => (
					<button
						key={pill.id}
						type="button"
						onClick={() => handleBuilderPillClick(pill.id)}
						style={{
							padding: "8px 18px",
							fontSize: 11,
							fontWeight: 700,
							textTransform: "uppercase",
							letterSpacing: ".06em",
							border: `1px solid ${t.accent}`,
							background: t.accent,
							color: "#ffffff",
							borderRadius: 6,
							cursor: "pointer",
							transition: "background .15s"
						}}
						onMouseEnter={(e) => {
							e.currentTarget.style.background = "#4842c4";
						}}
						onMouseLeave={(e) => {
							e.currentTarget.style.background = t.accent;
						}}
					>
						{pill.label}
					</button>
				))}
			</div>
			<span style={{
				fontSize: 11, color: "#94a3b8", fontStyle: "italic"
			}}>
				Open the page builder to edit the homepage, header, or footer template.
			</span>
		</div>
	);

	if (loading) {
		return (
			<div className="flex items-center justify-center py-12">
				<LoadingSpinner text="Loading page styles..." theme={t} />
			</div>
		);
	}

	return (
		<>
			<div className="flex flex-col gap-6">
				<PageTypeTabs theme={t} />

				{visibleCategories.length === 0 ? (
					<div
						className="rounded-lg p-6 text-center text-[13px]"
						style={{
							border: "1px solid #d5d9e2", background: "#fff", color: "#64748b"
						}}
					>
						No style overrides available for this page type.
					</div>
				) : (
					visibleCategories.map((category) => {
						const isHomepageCategory = category.items.some(it => it.dataKey === "homepageEditor");
						return (
							<div key={category.label}>
								<p
									className="uppercase text-[10px] font-semibold tracking-[.08em] mb-3"
									style={{ color: t.contentLabelText }}
								>
									{category.label}
								</p>
								<div
									className="rounded-lg"
									style={{
										border: "1px solid #d5d9e2", background: "#fff", padding: 16
									}}
								>
									{isHomepageCategory ? (
										renderHomepageSimpleRow()
									) : (
										<div
											style={{
												display: "grid",
												// "Text" keeps the paired 2-col layout (color + font per row).
												// Single-item categories stay compact (don't stretch across panel).
												// 2+ item categories fill the full row, item count = column count.
												gridTemplateColumns: category.label === "Text"
													? "repeat(2, minmax(0, 1fr))"
													: category.items.length === 1
														? "240px"
														: `repeat(${category.items.length}, minmax(0, 1fr))`,
												gap: 16
											}}
										>
											{category.items.map((item) => {
												if (item.kind === "color") {
													return renderColorField(item);
												}
												if (item.kind === "font") {
													return renderFontField(item);
												}
												if (item.kind === "select") {
													return renderSelectField(item);
												}
												return null;
											})}
										</div>
									)}
								</div>
							</div>
						);
					})
				)}

				{activePageType !== "homepage" && (
					<div className="flex items-center justify-end gap-2">
						<button
							type="button"
							onClick={handleReset}
							disabled={!isDirty || saving}
							style={{
								padding: "8px 16px",
								fontSize: 11,
								fontWeight: 600,
								textTransform: "uppercase",
								letterSpacing: ".04em",
								border: "1px solid #d4d4e8",
								background: "#ffffff",
								color: "#64748b",
								borderRadius: 6,
								cursor: !isDirty || saving ? "default" : "pointer",
								opacity: !isDirty || saving ? 0.5 : 1
							}}
						>
							Reset
						</button>
						<button
							type="button"
							onClick={handleSave}
							disabled={!isDirty || saving}
							style={{
								padding: "8px 24px",
								fontSize: 11,
								fontWeight: 600,
								textTransform: "uppercase",
								letterSpacing: ".04em",
								border: `1px solid ${t.accent}`,
								background: t.accent,
								color: "#ffffff",
								borderRadius: 6,
								cursor: !isDirty || saving ? "default" : "pointer",
								opacity: !isDirty || saving ? 0.6 : 1
							}}
						>
							{saving ? "Saving..." : "Save"}
						</button>
					</div>
				)}
			</div>

			{toast && (
				<Toast
					message={toast.message}
					type={toast.type}
					onDone={() => setToast(null)}
				/>
			)}
		</>
	);
}
