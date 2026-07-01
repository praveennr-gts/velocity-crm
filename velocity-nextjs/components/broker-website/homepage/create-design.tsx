"use client";

import React, {
	useEffect, useMemo, useRef, useState
} from "react";
import { useAuth } from "@/store/crm-auth";
import type { IHomePageTemplate } from "@/interfaces/components/BrokerWebsiteManagement/IHomePageTemplate";
import {
	useAppDispatch, useAppSelector
} from "@/store/hooks";
import { brokerWebsiteActions } from "@/store/slices/BrokerWebsite/BrokerWebsiteState";
import { homepageBuilderContentActions } from "@/store/slices/BrokerWebsite/HomepageBuilderContentState";
import { deserializeTemplate } from "@/components/homepage-builder/serializer";
import { bakeTemplateOverridesIntoSections } from "../preview/preview-payload";
import { generateFourColorChain } from "@/utils/color";
import ColorPopover from "../style-guide/color-popover";
import Dropdown from "@/components/dropdown";
import Toast from "../toast";
import LoadingSpinner from "../loading-spinner";
import type { BrokerWebsiteTheme } from "../theme";
import { defaultTheme } from "../theme";
import { vWebsiteStudioApi } from "@/lib/crm/client";

const TEMPLATES_PER_PAGE = 3;

const CHECKER_BG =
	"conic-gradient(#64748b 25%, #e2e8f0 0 50%, #64748b 0 75%, #e2e8f0 0)";
const CHECKER_BG_SIZE = "6px 6px";

function getPageStylePreview(style: "1" | "2" | "3", colors: string[]) {
	const primary = colors[0] ?? "#5a52e0";
	if (style === "1") return { headerBg: "transparent", titlesBg: primary, pageBg: "#000000" };
	if (style === "2") return { headerBg: primary, titlesBg: primary, pageBg: "#ffffff" };
	return { headerBg: "#ffffff", titlesBg: "#E8E8E8", pageBg: "#ffffff" };
}

const TITLE_PARSE = /Collection\s+(\d+)\s*:\s*Version\s+(\d+)/i;
function templateSortKey(title: string): [number, number, string] {
	const m = TITLE_PARSE.exec(title || "");
	if (!m) return [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, title || ""];
	return [parseInt(m[1], 10), parseInt(m[2], 10), title];
}

interface CreateDesignProps {
	theme?: BrokerWebsiteTheme;
}

type PageStyleId = "1" | "2" | "3";

const PAGE_STYLE_OPTIONS: { id: PageStyleId; label: string; description: string }[] = [
	{ id: "1", label: "Progressive", description: "Transparent header, primary-color titles, black page" },
	{ id: "2", label: "Creative", description: "Primary-color header, primary-color titles, white page" },
	{ id: "3", label: "Traditional", description: "White header, light-gray titles, white page" }
];

interface TemplateOverrides {
	Colors: string[];
	HeaderStyle: any;
	FooterStyle: any;
	TitlesBgColor: string;
	TitlesTextColor: string;
	PageBackground: string;
	PageTextColor: string;
	IdCategory: number;
	Category: number;
	Fonts?: { PrimaryFont: string; SecondaryFont: string };
}

function buildOverrides(colors: string[], pageStyle: PageStyleId, fonts?: { PrimaryFont: string; SecondaryFont: string }): TemplateOverrides {
	const base = { Colors: colors, ...(fonts ? { Fonts: fonts } : {}) };
	if (pageStyle === "2") {
		return {
			...base,
			HeaderStyle: { props: { properties: { logo_style: "white", hp_logo_style: "white", background_type: "site" }, styles: { hp_headerContainerBackgroundColor_alpha: 100, headerContainerBackgroundColor: "var(--style-color-0)", headerContainerPosition: "fixed", navigationItemTopLevelTextColor: "var(--style-color-4)", hp_navigationItemTopLevelTextColor: "var(--style-color-4)" } } },
			FooterStyle: { props: { styles: { containerBackgroundColor: "var(--style-color-0)", footerContainerBackgroundColor: "var(--style-color-0)" } } },
			TitlesBgColor: "var(--style-color-0)", TitlesTextColor: "var(--style-color-4)",
			PageBackground: "#ffffff", PageTextColor: "#58585A", IdCategory: 2, Category: 2
		};
	}
	if (pageStyle === "3") {
		return {
			...base,
			HeaderStyle: { props: { properties: { logo_style: "dark", hp_logo_style: "dark", background_type: "site" }, styles: { hp_headerContainerBackgroundColor_alpha: 100, hp_headerContainerBackgroundColor: "var(--style-color-4)", headerContainerBackgroundColor: "var(--style-color-4)", headerContainerPosition: "relative", navigationContainerBackgroundColor: "var(--style-color-0)", hp_navigationContainerBackgroundColor: "var(--style-color-0)" } } },
			FooterStyle: { props: { styles: { containerBackgroundColor: "#58585A", footerContainerBackgroundColor: "#58585A" } } },
			TitlesBgColor: "#E8E8E8", TitlesTextColor: "var(--style-color-0)",
			PageBackground: "#FFFFFF", PageTextColor: "#58585A", IdCategory: 3, Category: 3
		};
	}
	return {
		...base,
		HeaderStyle: { props: { properties: { logo_style: "white", hp_logo_style: "white", background_type: "transparent" }, styles: { hp_headerContainerBackgroundColor_alpha: 25, headerContainerBackgroundColor_alpha: 25, hp_headerContainerBackgroundColor: "var(--style-color-0)", headerContainerBackgroundColor: "var(--style-color-0)", headerContainerPosition: "relative", navigationItemTopLevelTextColor: "var(--style-color-4)", hp_navigationItemTopLevelTextColor: "var(--style-color-4)" } } },
		FooterStyle: { props: { styles: { containerBackgroundColor: "#000000", footerContainerBackgroundColor: "#000000", footerContainerTextColor: "var(--style-color-4)" } } },
		TitlesBgColor: "var(--style-color-0)", TitlesTextColor: "var(--style-color-4)",
		PageBackground: "#000000", PageTextColor: "#ffffff", IdCategory: 1, Category: 1
	};
}

function applyOverridesToTemplate(template: IHomePageTemplate, overrides: TemplateOverrides): IHomePageTemplate {
	return { ...template, ...overrides } as IHomePageTemplate;
}

export default function CreateDesign({ theme = defaultTheme }: CreateDesignProps) {
	const t = theme;
	const user = useAuth(s => s.user);
	const dispatch = useAppDispatch();

	const templates = useAppSelector(s => s.brokerWebsite.templates);
	const templatesLoaded = useAppSelector(s => s.brokerWebsite.templatesLoaded);
	const loading = !templatesLoaded;

	const defaultTemplates = useMemo(() => {
		const filtered = templates.filter(tpl => tpl.UserTheme === false);
		return filtered.slice().sort((a, b) => {
			const ka = templateSortKey(a.Title);
			const kb = templateSortKey(b.Title);
			if (ka[0] !== kb[0]) return ka[0] - kb[0];
			if (ka[1] !== kb[1]) return ka[1] - kb[1];
			return ka[2].localeCompare(kb[2]);
		});
	}, [templates]);

	const activeUserTemplate = useMemo(
		() => templates.find(tpl => tpl.IsCurrentTemplate && tpl.UserTheme) ?? null,
		[templates]
	);

	// Group templates into collections (Collection N: Version M)
	const collections = useMemo(() => {
		const map = new Map<number, IHomePageTemplate[]>();
		for (const tpl of defaultTemplates) {
			const m = TITLE_PARSE.exec(tpl.Title || "");
			if (!m) continue;
			const collNum = parseInt(m[1], 10);
			const arr = map.get(collNum) ?? [];
			arr.push(tpl);
			map.set(collNum, arr);
		}
		return Array.from(map.entries())
			.map(([num, variants]) => ({
				collectionNumber: num,
				variants: variants.slice().sort((a, b) => {
					const am = TITLE_PARSE.exec(a.Title || "");
					const bm = TITLE_PARSE.exec(b.Title || "");
					return (am ? parseInt(am[2], 10) : 0) - (bm ? parseInt(bm[2], 10) : 0);
				})
			}))
			.sort((a, b) => a.collectionNumber - b.collectionNumber);
	}, [defaultTemplates]);

	const initialPrimary = activeUserTemplate?.Colors?.[0] ?? "#00004B";
	const initialPageStyle = (() => {
		const cat = activeUserTemplate?.IdCategory;
		if (cat === 2 || cat === 3) return String(cat) as PageStyleId;
		return "1" as PageStyleId;
	})();

	const [primaryColor, setPrimaryColor] = useState<string>(initialPrimary);
	const [pageStyle, setPageStyle] = useState<PageStyleId>(initialPageStyle);
	const [syncedFromActive, setSyncedFromActive] = useState(false);
	const [selectedCollectionNumber, setSelectedCollectionNumber] = useState<number | null>(null);
	const [variantByCollection, setVariantByCollection] = useState<Record<number, number>>({});
	const [pickerOpen, setPickerOpen] = useState(false);
	const colorSwatchRef = useRef<HTMLDivElement | null>(null);
	const [saving, setSaving] = useState(false);
	const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
	const fetchedTemplatesRef = useRef<Map<number, IHomePageTemplate>>(new Map());

	const derivedColors = useMemo(() => generateFourColorChain(primaryColor), [primaryColor]);

	// Derived selection state
	const selectedCollection = collections.find(c => c.collectionNumber === selectedCollectionNumber) ?? null;
	const selectedVariantIdx = selectedCollection ? (variantByCollection[selectedCollection.collectionNumber] ?? 0) : 0;
	const selectedTemplate = selectedCollection
		? (selectedCollection.variants[selectedVariantIdx] ?? selectedCollection.variants[0] ?? null)
		: null;
	const selectedTemplateId = selectedTemplate?.TemplateId ?? null;
	const selectedCollectionIdx = selectedCollection
		? collections.findIndex(c => c.collectionNumber === selectedCollection.collectionNumber)
		: -1;
	const pageCount = Math.max(1, Math.ceil(collections.length / TEMPLATES_PER_PAGE));
	const currentPage = selectedCollectionIdx >= 0 ? Math.floor(selectedCollectionIdx / TEMPLATES_PER_PAGE) : 0;
	const pagedCollections = collections.slice(
		currentPage * TEMPLATES_PER_PAGE,
		currentPage * TEMPLATES_PER_PAGE + TEMPLATES_PER_PAGE
	);
	const canMovePrev = selectedCollectionIdx > 0;
	const canMoveNext = selectedCollectionIdx >= 0 && selectedCollectionIdx < collections.length - 1;

	useEffect(() => {
		if (syncedFromActive || !activeUserTemplate) return;
		if (activeUserTemplate.Colors?.[0]) setPrimaryColor(activeUserTemplate.Colors[0]);
		const cat = activeUserTemplate.IdCategory;
		if (cat === 1 || cat === 2 || cat === 3) setPageStyle(String(cat) as PageStyleId);
		setSyncedFromActive(true);
	}, [activeUserTemplate, syncedFromActive]);

	useEffect(() => {
		if (selectedCollectionNumber === null && collections.length > 0) {
			setSelectedCollectionNumber(collections[0].collectionNumber);
		}
	}, [collections, selectedCollectionNumber]);

	useEffect(() => () => {
		dispatch(brokerWebsiteActions.setPreviewOverrideTemplate(null));
		dispatch(brokerWebsiteActions.clearLivePreviewCSS());
	}, [dispatch]);

	useEffect(() => {
		dispatch(brokerWebsiteActions.setLivePreviewCSS({ colors: derivedColors }));
	}, [derivedColors, dispatch]);

	const derivedColorsRef = useRef(derivedColors);
	derivedColorsRef.current = derivedColors;

	useEffect(() => {
		if (!user || !selectedTemplateId) return;
		let cancelled = false;
		const cached = fetchedTemplatesRef.current.get(selectedTemplateId);
		const applyOverride = (full: IHomePageTemplate) => {
			if (cancelled) return;
			const overrides = buildOverrides(derivedColorsRef.current, pageStyle);
			dispatch(brokerWebsiteActions.setPreviewOverrideTemplate({
				...applyOverridesToTemplate(full, overrides),
				IsCurrentTemplate: true,
				UserTheme: true
			}));
		};
		if (cached) {
			applyOverride(cached);
			return () => { cancelled = true; };
		}
		vWebsiteStudioApi.getBrokerHomepageTemplateById(selectedTemplateId)
			.then((data: any) => {
				if (cancelled || !data?.status || !data?.data) return;
				fetchedTemplatesRef.current.set(selectedTemplateId, data.data);
				applyOverride(data.data);
			})
			.catch(() => {});
		return () => { cancelled = true; };
	}, [user, selectedTemplateId, pageStyle, dispatch]);

	const handlePrev = () => {
		if (!canMovePrev) return;
		setSelectedCollectionNumber(collections[selectedCollectionIdx - 1].collectionNumber);
	};

	const handleNext = () => {
		if (!canMoveNext) return;
		setSelectedCollectionNumber(collections[selectedCollectionIdx + 1].collectionNumber);
	};

	// (3) Design Layouts dropdown — picking a specific "Collection N: Version M"
	const handleDropdownSelect = (templateId: string) => {
		const id = Number(templateId);
		const tpl = defaultTemplates.find(t => t.TemplateId === id);
		if (!tpl) return;
		const m = TITLE_PARSE.exec(tpl.Title || "");
		if (m) {
			const collNum = parseInt(m[1], 10);
			const versionIdx = parseInt(m[2], 10) - 1;
			setSelectedCollectionNumber(collNum);
			setVariantByCollection(prev => ({ ...prev, [collNum]: versionIdx }));
		}
	};

	const handleEdit = async () => {
		if (!user || !selectedTemplate) return;
		try {
			const data = await vWebsiteStudioApi.getBrokerHomepageTemplateById(selectedTemplate.TemplateId) as any;
			if (!data?.status || !data?.data) {
				setToast({ message: "Failed to load template", type: "error" });
				return;
			}
			const overrides = buildOverrides(derivedColors, pageStyle);
			const withOverrides = applyOverridesToTemplate(data.data, overrides);
			const baked = bakeTemplateOverridesIntoSections(withOverrides);
			const draft: IHomePageTemplate = {
				...baked,
				TemplateId: 0,
				IsCurrentTemplate: false,
				UserTheme: true,
				Title: `${data.data.Title ?? "New Design"} - Copy`
			};
			const deserialized = deserializeTemplate(draft);
			if (!deserialized) {
				setToast({ message: "Template Sections JSON is invalid", type: "error" });
				return;
			}
			dispatch(homepageBuilderContentActions.loadFromTemplate(deserialized));
		}
		catch {
			setToast({ message: "Failed to load template", type: "error" });
		}
	};

	const doSave = async (publish: boolean) => {
		if (!user || !selectedTemplate) return;
		setSaving(true);
		try {
			const fetchData = await vWebsiteStudioApi.getBrokerHomepageTemplateById(selectedTemplate.TemplateId) as any;
			if (!fetchData?.status || !fetchData?.data) {
				setToast({ message: "Failed to load template", type: "error" });
				return;
			}
			const overrides = buildOverrides(derivedColors, pageStyle);
			const withOverrides = applyOverridesToTemplate(fetchData.data, overrides);
			const baked = bakeTemplateOverridesIntoSections(withOverrides);
			const payload = {
				title: selectedTemplate.Title ?? "New Design",
				primaryColor: baked.Colors[0] ?? "",
				secondaryColor: baked.Colors[1] ?? "",
				tertiaryColor: baked.Colors[2] ?? "",
				accentColor: baked.Colors[3] ?? "",
				primaryFont: baked.Fonts?.PrimaryFont ?? "",
				secondaryFont: baked.Fonts?.SecondaryFont ?? "",
				sections: baked.Sections,
				previewImage: baked.PreviewImage,
				idCategory: baked.IdCategory ?? 1,
				userTheme: true,
			};
			const saveData = await vWebsiteStudioApi.createBrokerHomepageTemplate(payload) as any;
			if (!saveData?.status) {
				setToast({ message: "Save failed", type: "error" });
				return;
			}
			const savedTemplate = saveData.data ?? {};
			const nowMs = Date.now();
			const saved: IHomePageTemplate = {
				...baked,
				TemplateId: savedTemplate.templateId ?? 0,
				IsCurrentTemplate: false,
				UserTheme: true,
				Updated: new Date(nowMs).toISOString(),
				Created: new Date(nowMs).toISOString(),
			};
			dispatch(brokerWebsiteActions.upsertTemplate(saved));
			if (publish && saved.TemplateId) {
				try {
					await vWebsiteStudioApi.activateBrokerHomepageTemplate(saved.TemplateId);
					dispatch(brokerWebsiteActions.setActiveTemplate(saved.TemplateId));
				}
				catch { /* activation failure doesn't block save */ }
			}
			dispatch(brokerWebsiteActions.bumpPreviewVersion());
			setToast({ message: publish ? "Design saved & published" : "Design saved", type: "success" });
		}
		catch {
			setToast({ message: "Save failed", type: "error" });
		}
		finally {
			setSaving(false);
		}
	};

	if (loading) {
		return <div style={{ padding: 24 }}><LoadingSpinner text="Loading templates..." /></div>;
	}

	if (defaultTemplates.length === 0) {
		return <div style={{ padding: 32, color: "#64748b", fontSize: 13 }}>No default templates available.</div>;
	}

	const disabled = saving || !selectedTemplate;

	const greyBtn: React.CSSProperties = {
		padding: "6px 22px",
		border: "1px solid #b0b0b0",
		background: "#e8e8e8",
		color: "#444",
		fontSize: 13,
		fontWeight: 600,
		letterSpacing: ".04em",
		textTransform: "uppercase",
		cursor: disabled ? "default" : "pointer",
		opacity: disabled ? 0.5 : 1,
		borderRadius: 3,
		whiteSpace: "nowrap"
	};

	const pageStyleLabel = PAGE_STYLE_OPTIONS.find(o => o.id === pageStyle)?.label ?? "Style";
	const pageStyleOptions = PAGE_STYLE_OPTIONS.map(opt => ({
		value: opt.id,
		label: opt.label,
		tooltip: opt.description
	}));

	const pageStylePreview = getPageStylePreview(pageStyle, derivedColors);

	return (
		<div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>

			{/* ── Toolbar section ─────────────────────────────────────────── */}
			<div style={{
				background: "#f2f2f2",
				borderBottom: "1px solid #d8d8d8",
				padding: "14px 16px 12px"
			}}>
				{/* Row 1 — three numbered controls */}
				<div style={{
					display: "flex",
					alignItems: "center",
					gap: 28,
					flexWrap: "wrap",
					marginBottom: 12
				}}>

					{/* (1) Website Colors */}
					<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
						<span style={{ fontSize: 13, color: "#555" }}>(1) Website Colors</span>
						<div
							ref={colorSwatchRef}
							role="button"
							onClick={() => setPickerOpen(true)}
							style={{
								display: "flex",
								alignItems: "stretch",
								border: "1px solid #b0b0b0",
								borderRadius: 2,
								overflow: "hidden",
								cursor: "pointer",
								height: 26
							}}
						>
							{derivedColors.map((c, i) => (
								<div
									key={i}
									style={{
										width: 26,
										background: c,
										backgroundImage: c === "transparent" ? "conic-gradient(#ccc 25%, #fff 0 50%, #ccc 0 75%, #fff 0)" : undefined,
										backgroundSize: "6px 6px"
									}}
								/>
							))}
							<div style={{
								width: 22,
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								background: "#e0e0e0",
								borderLeft: "1px solid #b0b0b0",
								fontSize: 9,
								color: "#555"
							}}>
								▼
							</div>
						</div>
					</div>

					{/* (2) Page Style */}
					<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
						<span style={{ fontSize: 13, color: "#555" }}>(2) Page Style</span>
						<div style={{ minWidth: 150 }}>
							<Dropdown
								label={pageStyleLabel}
								value={pageStyle}
								onChange={v => setPageStyle(v as PageStyleId)}
								options={pageStyleOptions}
								variant="light"
								height={26}
								className="cd-dropdown-compact"
								panelClassName="cd-dropdown-compact"
							/>
						</div>
					</div>

					{/* (3) Design Layouts */}
					<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
						<span style={{ fontSize: 13, color: "#555" }}>(3) Design Layouts</span>
						<div style={{ minWidth: 200 }}>
							<Dropdown
								label={selectedTemplate?.Title ?? "Select layout"}
								value={String(selectedTemplateId ?? "")}
								onChange={handleDropdownSelect}
								options={defaultTemplates.map(tpl => ({
									value: String(tpl.TemplateId),
									label: tpl.Title
								}))}
								variant="light"
								height={26}
								className="cd-dropdown-compact"
								panelClassName="cd-dropdown-compact"
							/>
						</div>
					</div>
				</div>

				{/* Row 2 — action buttons */}
				<div style={{ display: "flex", gap: 8 }}>
					<button type="button" style={greyBtn} disabled={disabled} onClick={handleEdit}>
						Edit
					</button>
					<button type="button" style={greyBtn} disabled={disabled} onClick={() => doSave(false)}>
						{saving ? "Saving…" : "Save"}
					</button>
					<button type="button" style={greyBtn} disabled={disabled} onClick={() => doSave(true)}>
						{saving ? "Publishing…" : "Publish"}
					</button>
				</div>
			</div>

			{/* ── Dark DESIGN LAYOUTS bar ──────────────────────────────────── */}
			<div style={{
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				background: "#3a3f4b",
				padding: "8px 14px",
				flexShrink: 0
			}}>
				<span style={{
					color: "#fff",
					fontSize: 12,
					fontWeight: 700,
					textTransform: "uppercase",
					letterSpacing: ".08em"
				}}>
					Design Layouts
				</span>
				<div style={{ display: "flex", gap: 4 }}>
					<button
						type="button"
						onClick={handlePrev}
						disabled={!canMovePrev}
						aria-label="Previous"
						style={{
							width: 26,
							height: 26,
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							background: canMovePrev ? "#555b6e" : "transparent",
							border: "none",
							borderRadius: 3,
							color: canMovePrev ? "#fff" : "#555b6e",
							cursor: canMovePrev ? "pointer" : "default",
							fontSize: 12,
							lineHeight: 1
						}}
					>
						◄
					</button>
					<button
						type="button"
						onClick={handleNext}
						disabled={!canMoveNext}
						aria-label="Next"
						style={{
							width: 26,
							height: 26,
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							background: canMoveNext ? "#555b6e" : "transparent",
							border: "none",
							borderRadius: 3,
							color: canMoveNext ? "#fff" : "#555b6e",
							cursor: canMoveNext ? "pointer" : "default",
							fontSize: 12,
							lineHeight: 1
						}}
					>
						►
					</button>
				</div>
			</div>

			{/* ── Thumbnail grid — plain images, one per collection ────────── */}
			<div style={{
				display: "grid",
				gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
				gap: 0,
				flex: 1,
				minHeight: 0,
				background: "#fff"
			}}>
				{pagedCollections.map((coll) => {
					const isSelected = coll.collectionNumber === selectedCollectionNumber;
					const variantIdx = variantByCollection[coll.collectionNumber] ?? 0;
					const activeVariant = coll.variants[variantIdx] ?? coll.variants[0];
					return (
						<div
							key={coll.collectionNumber}
							role="button"
							tabIndex={0}
							onClick={() => setSelectedCollectionNumber(coll.collectionNumber)}
							onKeyDown={e => e.key === "Enter" && setSelectedCollectionNumber(coll.collectionNumber)}
							style={{
								position: "relative",
								overflow: "hidden",
								cursor: "pointer",
								outline: isSelected ? "3px solid #5a52e0" : "none",
								outlineOffset: -3,
								minHeight: 180
							}}
						>
							{activeVariant?.PreviewImage ? (
								// eslint-disable-next-line @next/next/no-img-element
								<img
									src={activeVariant.PreviewImage}
									alt={activeVariant.Title ?? `Collection ${coll.collectionNumber}`}
									style={{
										position: "absolute",
										inset: 0,
										width: "100%",
										height: "100%",
										objectFit: "cover",
										objectPosition: "top left",
										display: "block"
									}}
								/>
							) : (
								<div style={{
									position: "absolute",
									inset: 0,
									background: "#f1f5f9",
									display: "flex",
									alignItems: "center",
									justifyContent: "center",
									fontSize: 11,
									color: "#94a3b8"
								}}>
									No preview
								</div>
							)}
						</div>
					);
				})}
			</div>

			{pickerOpen && colorSwatchRef.current && (
				<ColorPopover
					anchorEl={colorSwatchRef.current}
					initialColor={primaryColor}
					onChange={hex => setPrimaryColor(hex)}
					onClose={() => setPickerOpen(false)}
					accent={t.btnPrimaryBg}
				/>
			)}

			{toast && (
				<Toast message={toast.message} type={toast.type} onDone={() => setToast(null)} />
			)}
		</div>
	);
}
