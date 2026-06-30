"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/store/crm-auth";
import { useWebsitePublishState } from "@/lib/crm/useWebsitePublishState";

const TABS = [
  { key: "style",    label: "Style" },
  { key: "carousel", label: "Carousel" },
  { key: "pages",    label: "Page Manager" },
  { key: "homepage", label: "Homepage Designer" },
  { key: "publish",  label: "Publish" },
] as const;

type TabKey = typeof TABS[number]["key"];

export default function BrokerWebsitePage() {
  const router = useRouter();
  const user   = useAuth((s) => s.user);
  const [tab, setTab] = useState<TabKey>("style");

  useEffect(() => {
    if (user === null) router.push("/login");
  }, [user, router]);

  const { publishEnabled, purchaseEnabled, launchEnabled, loading: publishLoading } =
    useWebsitePublishState();

  if (!user) return null;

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

      <div className="tab-bar" style={{ display: "flex", gap: "4px", borderBottom: "1px solid #e2e8f0", marginBottom: "20px" }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{
              padding: "8px 16px",
              border: "none",
              background: "none",
              cursor: "pointer",
              fontWeight: tab === t.key ? 600 : 400,
              borderBottom: tab === t.key ? "2px solid #3b82f6" : "2px solid transparent",
              color: tab === t.key ? "#3b82f6" : "#64748b",
              marginBottom: "-1px",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ color: "#94a3b8", padding: "32px 0", textAlign: "center" }}>
        <TabContent tab={tab} />
      </div>
    </div>
  );
}

function TabContent({ tab }: { tab: TabKey }) {
  const labels: Record<TabKey, string> = {
    style:    "Style Management — FE Phase 2",
    carousel: "Media Carousel — FE Phase 3",
    pages:    "Page Manager — FE Phase 4",
    homepage: "Homepage Designer — FE Phase 5",
    publish:  "Publish & Launch — FE Phase 6",
  };
  return <p>{labels[tab]}</p>;
}
