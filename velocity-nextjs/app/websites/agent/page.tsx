"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/store/crm-auth";
import { vWebsiteStudioApi, AgentActivationStatus } from "@/lib/crm/client";

const TABS = [
  { key: "config",    label: "Config" },
  { key: "templates", label: "Templates" },
  { key: "publish",   label: "Publish" },
] as const;

type TabKey = typeof TABS[number]["key"];

export default function AgentWebsitePage() {
  const router = useRouter();
  const user   = useAuth((s) => s.user);
  const [tab, setTab]               = useState<TabKey>("config");
  const [activation, setActivation] = useState<AgentActivationStatus | null>(null);
  const [loading, setLoading]       = useState(true);

  useEffect(() => {
    if (user === null) { router.push("/login"); return; }
    vWebsiteStudioApi.getAgentActivation()
      .then((res) => setActivation(res.data ?? null))
      .catch(() => setActivation(null))
      .finally(() => setLoading(false));
  }, [user, router]);

  if (!user) return null;

  return (
    <div style={{ padding: "24px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
        <h1 style={{ fontSize: "20px", fontWeight: 600, margin: 0 }}>Agent Website Studio</h1>
        {!loading && activation && (
          <span className={`badge ${activation.isActive ? "badge-success" : "badge-warning"}`}>
            {activation.isActive ? "Active" : "Inactive"}
          </span>
        )}
      </div>

      <div style={{ display: "flex", gap: "4px", borderBottom: "1px solid #e2e8f0", marginBottom: "20px" }}>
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
    config:    "Agent Configuration — FE Phase 6",
    templates: "Homepage Templates — FE Phase 6",
    publish:   "Publish — FE Phase 6",
  };
  return <p>{labels[tab]}</p>;
}
