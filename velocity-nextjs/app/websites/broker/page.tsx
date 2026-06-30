"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/store/crm-auth";
import { useWebsitePublishState } from "@/lib/crm/useWebsitePublishState";
import { useAppDispatch } from "@/store/hooks";
import { brokerWebsiteActions } from "@/store/slices/BrokerWebsite/BrokerWebsiteState";
import { vWebsiteStudioApi } from "@/lib/crm/client";
import type { IHomePageTemplate } from "@/interfaces/components/BrokerWebsiteManagement/IHomePageTemplate";
import StyleGuide from "@/components/broker-website/style-guide/style-guide";
import PageStyle from "@/components/broker-website/style-guide/page-style";
import DomainName from "@/components/broker-website/settings/domain-name";
import Seo from "@/components/broker-website/settings/seo";
import GoogleAnalytics from "@/components/broker-website/settings/google-analytics";
import GoogleMaps from "@/components/broker-website/settings/google-maps";
import { defaultTheme } from "@/components/broker-website/theme";

const TABS = [
  { key: "style",      label: "Style Guide" },
  { key: "page-style", label: "Page Style" },
  { key: "settings",   label: "Settings" },
  { key: "carousel",   label: "Carousel" },
  { key: "pages",      label: "Page Manager" },
  { key: "homepage",   label: "Homepage Designer" },
  { key: "publish",    label: "Publish" },
] as const;

type TabKey = typeof TABS[number]["key"];

type SettingsTab = "domain" | "seo" | "ga" | "maps";

const SETTINGS_TABS: { key: SettingsTab; label: string }[] = [
  { key: "domain", label: "Domain & SSL" },
  { key: "seo",    label: "SEO" },
  { key: "ga",     label: "Google Analytics" },
  { key: "maps",   label: "Google Maps" },
];

function mapTemplate(raw: any): IHomePageTemplate {
  return {
    TemplateId:        raw.templateId ?? 0,
    Title:             raw.title ?? "",
    Colors:            [raw.primaryColor ?? "", raw.secondaryColor ?? "", raw.tertiaryColor ?? "", raw.accentColor ?? ""],
    Fonts:             { PrimaryFont: raw.primaryFont ?? "", SecondaryFont: raw.secondaryFont ?? "" },
    IsCurrentTemplate: raw.isCurrentTemplate ?? false,
    UserTheme:         raw.userTheme ?? false,
    PreviewImage:      raw.previewImage ?? "",
    Sections:          raw.sections ?? "",
    Created:           raw.dateCreated ?? "",
    Updated:           raw.dateUpdated ?? "",
    Activated:         raw.dateActivated ?? "",
  };
}

export default function BrokerWebsitePage() {
  const router      = useRouter();
  const user        = useAuth((s) => s.user);
  const dispatch    = useAppDispatch();
  const [tab, setTab]             = useState<TabKey>("style");
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("domain");
  const theme = defaultTheme;

  useEffect(() => {
    if (user === null) router.push("/login");
  }, [user, router]);

  useEffect(() => {
    if (!user) return;
    const loadTemplates = async () => {
      try {
        const data = await vWebsiteStudioApi.getBrokerHomepageTemplates() as any;
        const raw: any[] = data?.data?.homePageTemplates ?? [];
        dispatch(brokerWebsiteActions.setTemplates(raw.map(mapTemplate)));
      } catch {
        // templates default to empty if unavailable
      }
    };
    loadTemplates();
  }, [user, dispatch]);

  const { publishEnabled, purchaseEnabled, launchEnabled, loading: publishLoading } =
    useWebsitePublishState();

  if (!user) return null;

  const t = theme;

  return (
    <div style={{ padding: "24px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
        <h1 style={{ fontSize: "20px", fontWeight: 600, margin: 0 }}>Brokerage Website Studio</h1>
        {!publishLoading && (
          <div style={{ display: "flex", gap: "8px" }}>
            <span className={`badge ${publishEnabled ? "badge-success" : "badge-warning"}`}>
              {publishEnabled ? "Publish ready" : "Publish pending"}
            </span>
            {purchaseEnabled && <span className="badge badge-warning">Purchase required</span>}
            {launchEnabled   && <span className="badge badge-success">Launch available</span>}
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: "4px", borderBottom: "1px solid #e2e8f0", marginBottom: "20px" }}>
        {TABS.map((tb) => (
          <button
            key={tb.key}
            onClick={() => setTab(tb.key)}
            style={{
              padding: "8px 16px",
              border: "none",
              background: "none",
              cursor: "pointer",
              fontWeight: tab === tb.key ? 600 : 400,
              borderBottom: tab === tb.key ? "2px solid #3b82f6" : "2px solid transparent",
              color: tab === tb.key ? "#3b82f6" : "#64748b",
              marginBottom: "-1px",
            }}
          >
            {tb.label}
          </button>
        ))}
      </div>

      <div>
        {tab === "style"      && <StyleGuide theme={t} />}
        {tab === "page-style" && <PageStyle theme={t} />}

        {tab === "settings" && (
          <div>
            <div style={{ display: "flex", gap: "4px", borderBottom: "1px solid #e2e8f0", marginBottom: "0" }}>
              {SETTINGS_TABS.map((st) => (
                <button
                  key={st.key}
                  onClick={() => setSettingsTab(st.key)}
                  style={{
                    padding: "8px 16px",
                    border: "none",
                    background: "none",
                    cursor: "pointer",
                    fontWeight: settingsTab === st.key ? 600 : 400,
                    borderBottom: settingsTab === st.key ? `2px solid ${t.accent}` : "2px solid transparent",
                    color: settingsTab === st.key ? t.accent : "#64748b",
                    marginBottom: "-1px",
                    fontSize: 13,
                  }}
                >
                  {st.label}
                </button>
              ))}
            </div>
            <div style={{ minHeight: 400 }}>
              {settingsTab === "domain" && <DomainName theme={t} />}
              {settingsTab === "seo"    && <Seo theme={t} />}
              {settingsTab === "ga"     && <GoogleAnalytics theme={t} />}
              {settingsTab === "maps"   && <GoogleMaps theme={t} />}
            </div>
          </div>
        )}

        {(tab === "carousel" || tab === "pages" || tab === "homepage" || tab === "publish") && (
          <div style={{ color: "#94a3b8", padding: "32px 0", textAlign: "center" }}>
            {tab === "carousel" && <p>Media Carousel — FE Phase 3</p>}
            {tab === "pages"    && <p>Page Manager — FE Phase 4</p>}
            {tab === "homepage" && <p>Homepage Designer — FE Phase 5</p>}
            {tab === "publish"  && <p>Publish &amp; Launch — FE Phase 6</p>}
          </div>
        )}
      </div>
    </div>
  );
}
