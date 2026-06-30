"use client";

import React, {
	useState, useEffect, useCallback
} from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	adminV4Tabs, mainTabs
} from "./config";
import type { MainTab } from "./config";
import { defaultTheme } from "./theme";
import type { BrokerWebsiteTheme } from "./theme";
import CustomPages from "./custom-pages";
import PageManager from "./page-manager";
import Carousel from "./carousel";
import SavedDesigns from "./homepage/saved-designs";
import CreateDesign from "./homepage/create-design";
import GoogleMaps from "./settings/google-maps";
import GoogleAnalytics from "./settings/google-analytics";
import Seo from "./settings/seo";
import DomainName from "./settings/domain-name";
import PreviewIframe from "./preview/preview-iframe";
import { useBrokerWebsiteTemplates } from "./hooks/useBrokerWebsiteTemplates";
import { useBrokerWebsiteNavigation } from "./hooks/useBrokerWebsiteNavigation";
import { useWebsitePublishState } from "./hooks/useWebsitePublishState";
import { useAdminAccountGroup } from "./hooks/useAdminAccountGroup";
import { useAdminContexts } from "./hooks/useAdminContexts";
import { useAdminLanguages } from "./hooks/useAdminLanguages";
import WebsitePublishBadge from "./website-publish-badge";
import HomepageBuilder from "@/components/homepage-builder/render";
import {
	useAppDispatch, useAppSelector
} from "@/store/hooks";
import { homepageBuilderContentActions } from "@/store/slices/BrokerWebsite/HomepageBuilderContentState";
import { brokerWebsiteActions } from "@/store/slices/BrokerWebsite/BrokerWebsiteState";
import StyleGuide from "./style-guide/style-guide";
import PageStyle from "./style-guide/page-style";
import AdminContextPicker from "./admin-context-picker";
import AdminContextSwitcher from "./admin-context-switcher";
import AdminStaticPages from "./admin-static-pages";

interface BrokerWebsiteProps {
	theme?: BrokerWebsiteTheme;
}

const ADMIN_V4_VISIBLE_TABS = new Set(["carousel", "navigation-menu", "static-pages"]);

export default function BrokerWebsite({ theme = defaultTheme }: BrokerWebsiteProps) {
	const t = theme;

	useBrokerWebsiteTemplates();
	useBrokerWebsiteNavigation();
	useAdminContexts();
	useAdminAccountGroup();
	useAdminLanguages();
	const publishState = useWebsitePublishState();
	const isAdminV4 = false;
	const adminContextSelected = useAppSelector(s => s.adminContext.selected);
	const needsAdminContextPicker = isAdminV4 && !adminContextSelected;

	const tabsForRole = isAdminV4 ? adminV4Tabs : mainTabs;
	const visibleMainTabs = isAdminV4
		? tabsForRole.filter(t => ADMIN_V4_VISIBLE_TABS.has(t.id))
		: tabsForRole;

	const dispatch = useAppDispatch();
	const builderOpen = useAppSelector(s => s.homepageBuilderContent.open);
	const closeBuilder = useCallback(() => {
		dispatch(homepageBuilderContentActions.closeBuilder());
	}, [dispatch]);

	/** Resolve a hash fragment to a main tab + sub-tab pair */
	const resolveHash = useCallback((hash: string): { mainTabId: string; subTabId?: string } | null => {
		const fragment = hash.replace(/^#/, "").toLowerCase();
		if (!fragment) {
			return null;
		}

		const mainMatch = tabsForRole.find(tab => tab.id === fragment);
		if (mainMatch) {
			return {
				mainTabId: mainMatch.id,
				subTabId: mainMatch.subTabs[0]?.id
			};
		}

		for (const tab of tabsForRole) {
			const subMatch = tab.subTabs.find(s => s.id === fragment);
			if (subMatch) {
				return {
					mainTabId: tab.id, subTabId: subMatch.id
				};
			}
		}

		return null;
	}, [tabsForRole]);

	const [activeMainTab, setActiveMainTab] = useState<string>(isAdminV4 ? "carousel" : "homepage");
	const [activeSubTabs, setActiveSubTabs] = useState<Record<string, string>>(() => {
		const defaults: Record<string, string> = {};
		for (const tab of tabsForRole) {
			if (tab.subTabs.length > 0) {
				defaults[tab.id] = tab.subTabs[0].id;
			}
		}
		return defaults;
	});

	// Apply hash on mount + listen for hash changes. Next.js App Router calls
	// history.pushState directly for same-path hash links, which fires neither
	// hashchange nor popstate. Wrap pushState/replaceState so we always get a
	// notification when the URL hash changes, regardless of who changed it.
	useEffect(() => {
		let lastHash: string | null = null;
		const applyHash = () => {
			if (window.location.hash === lastHash) {
				return;
			}
			lastHash = window.location.hash;
			const resolved = resolveHash(window.location.hash);
			if (resolved) {
				setActiveMainTab(resolved.mainTabId);
				if (resolved.subTabId) {
					setActiveSubTabs((prev) => {
						return {
							...prev, [resolved.mainTabId]: resolved.subTabId!
						};
					});
				}
			}
		};

		const originalPush = window.history.pushState;
		const originalReplace = window.history.replaceState;
		window.history.pushState = function (...args) {
			originalPush.apply(this, args);
			queueMicrotask(applyHash);
		};
		window.history.replaceState = function (...args) {
			originalReplace.apply(this, args);
			queueMicrotask(applyHash);
		};
		window.addEventListener("hashchange", applyHash);
		window.addEventListener("popstate", applyHash);
		applyHash();

		return () => {
			window.history.pushState = originalPush;
			window.history.replaceState = originalReplace;
			window.removeEventListener("hashchange", applyHash);
			window.removeEventListener("popstate", applyHash);
		};
	}, [resolveHash]);

	useEffect(() => {
		if (isAdminV4 && !ADMIN_V4_VISIBLE_TABS.has(activeMainTab)) {
			setActiveMainTab("carousel");
		}
	}, [isAdminV4, activeMainTab]);

	const currentMainTab: MainTab = visibleMainTabs.find(tab => tab.id === activeMainTab)
		|| mainTabs.find(tab => tab.id === activeMainTab)
		|| visibleMainTabs[0]
		|| mainTabs[0];
	const currentSubTabId = activeSubTabs[activeMainTab] || currentMainTab.subTabs[0]?.id;

	const updateHash = useCallback((hash: string) => {
		window.history.pushState(null, "", `#${hash}`);
	}, []);

	const handleMainTabChange = (mainTabId: string) => {
		setActiveMainTab(mainTabId);
		if (mainTabId === "homepage") {
			dispatch(brokerWebsiteActions.setActivePageType("homepage"));
		}
		updateHash(mainTabId);
	};

	const handleSubTabChange = (subTabId: string) => {
		setActiveSubTabs((prev) => {
			return {
				...prev,
				[activeMainTab]: subTabId
			};
		});
		if (activeMainTab === "homepage") {
			dispatch(brokerWebsiteActions.setActivePageType("homepage"));
		}
		updateHash(subTabId);
	};

	const renderTabContent = (mainTabId: string, subTabId: string, theme: BrokerWebsiteTheme) => {
		// Homepage → Saved Designs
		if (mainTabId === "homepage" && subTabId === "saved-designs") {
			return <SavedDesigns theme={theme} />;
		}

		// Homepage → Create Design
		if (mainTabId === "homepage" && subTabId === "create-design") {
			return <CreateDesign theme={theme} />;
		}

		// Pages → Page Manager (Velocity)
		if (mainTabId === "pages" && subTabId === "page-manager") {
			return <PageManager theme={theme} />;
		}

		// Pages → Custom Page (Velocity)
		if (mainTabId === "pages" && subTabId === "custom-pages") {
			return <CustomPages theme={theme} />;
		}

		// Admin V4 — Navigation Menu (renamed Page Manager)
		if (mainTabId === "navigation-menu") {
			return <PageManager theme={theme} />;
		}

		// Admin V4 — Static Pages (renamed Custom Page, admin-only renderer)
		if (mainTabId === "static-pages") {
			return <AdminStaticPages theme={theme} />;
		}

		// Style → Style Guide
		if (mainTabId === "style" && subTabId === "style-guide") {
			return <StyleGuide theme={theme} />;
		}

		// Style → Page Style
		if (mainTabId === "style" && subTabId === "page-style") {
			return <PageStyle theme={theme} />;
		}

		// Carousel → all sub-tabs dispatched by Carousel component
		if (mainTabId === "carousel") {
			return <Carousel subTabId={subTabId} theme={theme} />;
		}

		// Settings → Google Maps
		if (mainTabId === "settings" && subTabId === "google-maps") {
			return <GoogleMaps theme={theme} />;
		}

		// Settings → Google Analytics
		if (mainTabId === "settings" && subTabId === "google-analytics") {
			return <GoogleAnalytics theme={theme} />;
		}

		// Settings → SEO
		if (mainTabId === "settings" && subTabId === "seo") {
			return <Seo theme={theme} />;
		}

		// Settings → Domain Name
		if (mainTabId === "settings" && subTabId === "domain") {
			return <DomainName theme={theme} />;
		}

		// Default placeholder for tabs not yet implemented
		const mainTab = mainTabs.find(tab => tab.id === mainTabId);
		const subTab = mainTab?.subTabs.find(s => s.id === subTabId);
		return (
			<>
				<p className="uppercase text-[10px] font-semibold tracking-[.08em] mb-4" style={{ color: theme.contentLabelText }}>
					{subTab?.label}
				</p>
				<div
					className="rounded p-6 text-center text-[11px]"
					style={{
						border: `1px solid ${theme.contentPanelBorder}`,
						background: theme.contentPanelBg,
						color: theme.contentPanelText
					}}
				>
					Content for {mainTab?.label} &rarr; {subTab?.label}
				</div>
			</>
		);
	};

	return (
		<div className="flex flex-col h-[calc(100vh-5rem)] min-h-0" style={{ background: t.pageBg }}>
			{/* Header Bar */}
			<div
				className="flex items-center justify-between px-5"
				style={{
					height: 52,
					background: t.headerBg,
					borderBottom: `1px solid ${t.headerBorderColor}`
				}}
			>
				<div className="flex items-center gap-2">
					<svg width="20" height="20" viewBox="0 0 24 24" fill="none" overflow="visible" aria-hidden="true">
						<g transform="rotate(45 12 12)">
							<rect x="4.25" y="4.25" width="7" height="7" rx=".8" fill={t.logoFill1} />
							<rect x="12.75" y="4.25" width="7" height="7" rx=".8" fill={t.logoFill2} />
							<rect x="4.25" y="12.75" width="7" height="7" rx=".8" fill={t.logoFill3} />
							<rect x="12.75" y="12.75" width="7" height="7" rx=".8" fill={t.logoFill4} />
						</g>
					</svg>
					<span className="text-[11px] font-bold tracking-[.6px] uppercase" style={{ color: t.titleText }}>
						Website Design Studio
					</span>
					<span style={{ color: t.titleDivider }}>|</span>
					<span className="text-[11px] tracking-[.3px]" style={{ color: t.subtitleText }}>
						{currentMainTab.title}
					</span>
				</div>
				{isAdminV4
					? <AdminContextSwitcher theme={t} />
					: <WebsitePublishBadge state={publishState} onRefresh={publishState.refetch} />}
			</div>

			{needsAdminContextPicker && (
				<div className="flex flex-1 overflow-hidden">
					<AdminContextPicker theme={t} />
				</div>
			)}

			{/* Split Panel: Left (tabs + preview) | Right (sub-tabs + content) */}
			{!needsAdminContextPicker &&
			<div className="flex flex-1 overflow-hidden">
				{/* Left Column */}
				<div className="w-1/2 flex flex-col" style={{ borderRight: `1px solid ${t.leftColumnDivider}` }}>
					{/* Left Tabs — dp-tabs style with separators */}
					<div className="flex" style={{
						background: t.leftTabBarBg,
						borderBottom: `1px solid ${t.leftTabBarBorder}`
					}}>
						{visibleMainTabs.map((tab, index) => {
							const isActive = activeMainTab === tab.id;
							const isLast = index === visibleMainTabs.length - 1;
							return (
								<button
									key={tab.id}
									onClick={() => handleMainTabChange(tab.id)}
									className="flex items-center justify-center gap-1.5 text-[9.5px] uppercase tracking-[.4px] transition-all outline-none cursor-pointer flex-1"
									style={{
										height: 47,
										padding: 0,
										lineHeight: 1,
										border: "none",
										borderRight: isLast ? "none" : `1px solid ${t.leftTabSeparator}`,
										background: isActive ? t.leftTabActiveBg : t.leftTabInactiveBg,
										color: isActive ? t.leftTabActiveAccent : t.leftTabInactiveText,
										fontWeight: isActive ? 700 : 600
									}}
									onMouseEnter={(e) => {
										if (!isActive) {
											e.currentTarget.style.background = t.leftTabHoverBg;
											e.currentTarget.style.color = t.leftTabHoverText;
										}
									}}
									onMouseLeave={(e) => {
										if (!isActive) {
											e.currentTarget.style.background = t.leftTabInactiveBg;
											e.currentTarget.style.color = t.leftTabInactiveText;
										}
									}}
								>
									<FontAwesomeIcon icon={tab.icon} style={{
										width: 11, height: 11
									}} />
									<span>{tab.label}</span>
								</button>
							);
						})}
					</div>

					{/* Preview Area */}
					<div className="flex-1 min-h-0" style={{ background: t.previewBg }}>
						<PreviewIframe theme={t} />
					</div>
				</div>

				{/* Right Column — elevated surface */}
				<div className="w-1/2 flex flex-col" style={{ background: t.rightColumnBg }}>
					{/* Sub Tabs — segmented header row. Hidden when the active main tab
					    only has one (or zero) sub-tabs, since a single tab is redundant. */}
					<div
						className="flex relative"
						style={{
							background: t.rightTabBarBg,
							display: currentMainTab.subTabs.length > 1 ? undefined : "none"
						}}
					>
						{/* Bottom border line behind tabs */}
						<div className="absolute left-0 right-0 bottom-0" style={{
							height: 1, background: "#d5d9e2"
						}} />
						{currentMainTab.subTabs.map((subTab, index) => {
							const isActive = currentSubTabId === subTab.id;
							const isLast = index === currentMainTab.subTabs.length - 1;
							const SubIcon = subTab.icon;
							return (
								<button
									key={subTab.id}
									onClick={() => handleSubTabChange(subTab.id)}
									className="inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold outline-none cursor-pointer text-center"
									style={{
										height: 48,
										flex: 1,
										padding: "0 8px",
										letterSpacing: ".3px",
										border: "none",
										borderRight: isLast ? "none" : "1px solid #d5d9e2",
										background: isActive ? t.accent : "transparent",
										color: isActive ? "#fff" : t.rightTabInactiveText,
										fontWeight: isActive ? 700 : 600,
										transition: "color .15s, background .15s"
									}}
									onMouseEnter={(e) => {
										if (!isActive) {
											e.currentTarget.style.color = t.accent;
											e.currentTarget.style.background = "rgba(255,255,255,.5)";
										}
									}}
									onMouseLeave={(e) => {
										if (!isActive) {
											e.currentTarget.style.color = t.rightTabInactiveText;
											e.currentTarget.style.background = "transparent";
										}
									}}
								>
									{SubIcon && (
										<SubIcon
											size={13}
											strokeWidth={2.2}
											style={!isActive && subTab.iconColor ? { color: subTab.iconColor } : undefined}
										/>
									)}
									<span>{subTab.label}</span>
								</button>
							);
						})}
					</div>

					{/* Content Area */}
					<div className="flex-1 flex flex-col p-5 overflow-x-hidden overflow-y-auto spe-scroll-light min-h-0">
						{renderTabContent(activeMainTab, currentSubTabId, t)}
					</div>
				</div>
			</div>
			}
			{builderOpen && <HomepageBuilder onClose={closeBuilder} />}
		</div>
	);
}
