"use client";
import { useRouter } from "next/navigation";

export default function AccessDeniedPage() {
  const router = useRouter();
  return (
    <div style={{
      minHeight: "100vh", display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      background: "#f8fafc", gap: 24, padding: 32,
    }}>
      <div style={{
        background: "#fff", borderRadius: 12, padding: "48px 56px",
        boxShadow: "0 4px 24px rgba(0,0,0,.08)", textAlign: "center",
        maxWidth: 420, width: "100%",
      }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>🔒</div>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: "#0f172a", marginBottom: 10 }}>
          Access Denied
        </h1>
        <p style={{ fontSize: 14, color: "#64748b", lineHeight: 1.6, marginBottom: 32 }}>
          You don&apos;t have permission to view this page.
          Contact your administrator if you think this is a mistake.
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
          <button
            onClick={() => router.push("/dashboard")}
            style={{
              padding: "10px 24px", borderRadius: 8, border: "none",
              background: "#0f172a", color: "#fff", fontSize: 14,
              fontWeight: 600, cursor: "pointer",
            }}
          >
            Go to Dashboard
          </button>
          <button
            onClick={() => router.back()}
            style={{
              padding: "10px 24px", borderRadius: 8,
              border: "1px solid #e2e8f0", background: "#fff",
              color: "#475569", fontSize: 14, fontWeight: 500, cursor: "pointer",
            }}
          >
            Go Back
          </button>
        </div>
      </div>
    </div>
  );
}
