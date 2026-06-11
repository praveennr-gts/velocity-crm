"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { vDotnetApi } from "@/lib/crm/client";
import { VSpinner, VEmpty } from "@/components/ui";
import { Ic } from "@/components/crm/Ic";

// Card styles matching legacy listing-detail-overlay.tsx exactly
const CARD: React.CSSProperties = {
    background: "#fff", borderRadius: 10, border: "1px solid #d5d9e2",
    overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,.04)",
};
const HDR_BAR: React.CSSProperties = {
    display: "flex", alignItems: "center", padding: "6px 16px",
    background: "#eef1f6", minHeight: 42, boxSizing: "border-box",
    borderBottom: "1px solid #d5d9e2",
};
const TXT = "#334155";

function SHdr({ t, ic }: { t: string; ic?: string }) {
    return (
        <div style={{ ...HDR_BAR, gap: 6 }}>
            {ic && <Ic name={ic as any} size={14} style={{ color: "#94a3b8" }} />}
            <span style={{ fontSize: 11, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: ".5px" }}>{t}</span>
        </div>
    );
}

function Row({ label, value, idx, last }: { label: string; value: React.ReactNode; idx: number; last?: boolean }) {
    if (value === null || value === undefined || value === "") return null;
    return (
        <div style={{
            display: "flex", alignItems: "center", padding: "0 16px", minHeight: 42,
            background: idx % 2 ? "#f9fafb" : "#fff",
            borderBottom: last ? "none" : "1px solid #e5e7eb",
        }}>
            <span style={{ fontSize: 10, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: ".4px", width: 110, flexShrink: 0 }}>{label}</span>
            <span style={{ fontSize: 13, color: "#64748b", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</span>
        </div>
    );
}

interface Listing {
    idListing: string;
    idMLS: string | null;
    idWeb: string | null;
    address: string | null;
    addressDisplay: string | null;
    addrCity: string | null;
    addrState: string | null;
    addrCountry: string | null;
    addrCounty: string | null;
    addrNeighborhood: string | null;
    price: string | null;
    priceDisplay: string | null;
    priceLocal: number | null;
    realEstateTaxAnnual: string | null;
    realEstateTaxMonthly: string | null;
    monthlyCCMaintenance: string | null;
    sqFootAveragePrice: string | null;
    bedroom: string | null;
    bathsFull: string | null;
    bathsPartial: string | null;
    sqFeetInteriorDisplay: string | null;
    lotAcreage: string | null;
    lotSizeDisplay: string | null;
    builtYear: string | null;
    channel: string | null;
    decodeMarketStatus: string | null;
    decodePropertyType: string | null;
    dateAdded: string | null;
    daysOnMarket: number | null;
    propertyThumbnail: string | null;
    photos: Array<{ key: number; value: string }> | null;
    commentsLong: string | null;
    agentDirectoryNames: string | null;
    advertiserName: string | null;
    statusFlags: string[];
    isBrokerListing: boolean;
}

export default function ListingDetailPage({ id, onClose, isOverlay }: { id: string; onClose?: () => void; isOverlay?: boolean }) {
    const router = useRouter();
    const [listing, setListing] = useState<Listing | null>(null);
    const [loading, setLoading]     = useState(true);
    const [error, setError]         = useState<string | null>(null);
    const [activePhoto, setActivePhoto] = useState(0);

    const handleBack = () => { if (onClose) onClose(); else router.back(); };

    useEffect(() => {
        (vDotnetApi as any).getListing(id)
            .then((data: any) => { setListing(data as Listing); setLoading(false); })
            .catch((e: any) => { setError(e?.message ?? "Failed to load listing"); setLoading(false); });
    }, [id]);

    if (loading) return (
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "calc(100vh - 85px)" }}>
            <VSpinner size={36} />
        </div>
    );
    if (error || !listing) return (
        <div style={{ padding: 40 }}>
            <VEmpty title="Listing not found" subtitle={error ?? "This listing could not be loaded."} />
        </div>
    );

    const photos = listing.photos ?? (listing.propertyThumbnail ? [{ key: 1, value: listing.propertyThumbnail }] : []);
    const agents = (listing.agentDirectoryNames ?? "")
        .split(",").map(n => n.trim()).filter(Boolean)
        .filter((a, i, arr) => arr.indexOf(a) === i);  // dedupe

    return (
        <div style={{ height: isOverlay ? "100%" : "calc(100vh - 85px)", display: "flex", flexDirection: "column", overflow: "hidden" }}>

            {/* ── Dark hero header ── */}
            <div style={{ background: "#354560", flexShrink: 0 }}>
                <div style={{ background: "linear-gradient(to bottom, #1a2029, #354560)", padding: "20px 24px", boxShadow: "inset 0 1px 0 rgba(255,255,255,.08)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>

                        {/* Address */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 18, fontWeight: 700, color: "#fff", lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                {listing.addressDisplay || listing.address || "—"}
                            </div>
                            <div style={{ fontSize: 12, fontWeight: 500, color: "rgba(255,255,255,.55)", marginTop: 2 }}>
                                {[listing.addrCity, listing.addrState, listing.addrCountry].filter(Boolean).join(", ")}
                            </div>
                        </div>

                        {/* Stat boxes */}
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                            {[
                                { label: "Status",    value: listing.decodeMarketStatus ?? "Active" },
                                { label: "Days on Mkt", value: listing.daysOnMarket != null ? `${listing.daysOnMarket}d` : null },
                                { label: "MLS #",     value: listing.idMLS },
                                { label: "Channel",   value: listing.channel },
                            ].filter(s => s.value).map(s => (
                                <div key={s.label} style={{ height: 34, padding: "0 10px", background: "#1a2029", border: "1px solid #354560", borderRadius: 6, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minWidth: 70 }}>
                                    <span style={{ fontSize: 12, fontWeight: 700, color: "#fff", whiteSpace: "nowrap" }}>{s.value}</span>
                                    <span style={{ fontSize: 9, fontWeight: 600, color: "rgba(255,255,255,.45)", textTransform: "uppercase", letterSpacing: ".3px" }}>{s.label}</span>
                                </div>
                            ))}
                        </div>

                        {/* Back + close */}
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                            <button
                                onClick={handleBack}
                                style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", background: "rgba(255,255,255,.10)", border: "1px solid rgba(255,255,255,.2)", borderRadius: 5, color: "#fff", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                            >
                                ← Back
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* ── 4-column card grid ── */}
            <div style={{ flex: 1, overflow: "auto", padding: 24, background: "#f8f9fb" }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 16 }}>

                    {/* Photo */}
                    <div style={{ ...CARD, overflow: "hidden", background: "#e2e8f0", position: "relative", minHeight: 280, gridRow: "span 2" }}>
                        {photos.length > 0 ? (
                            <>
                                <img
                                    src={photos[activePhoto]?.value}
                                    alt=""
                                    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                                    onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
                                />
                                {photos.length > 1 && (
                                    <div style={{ position: "absolute", bottom: 8, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 4 }}>
                                        {photos.slice(0, 12).map((_, i) => (
                                            <div
                                                key={i}
                                                onClick={() => setActivePhoto(i)}
                                                style={{ width: 8, height: 8, borderRadius: "50%", background: i === activePhoto ? "#fff" : "rgba(255,255,255,.5)", cursor: "pointer", transition: "all .15s" }}
                                            />
                                        ))}
                                    </div>
                                )}
                                {photos.length > 1 && (
                                    <>
                                        <div onClick={() => setActivePhoto(p => Math.max(0, p - 1))}
                                            style={{ position: "absolute", left: 8, top: "50%", transform: "translateY(-50%)", width: 28, height: 28, borderRadius: "50%", background: "rgba(0,0,0,.4)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: 14, fontWeight: 700, userSelect: "none" }}>‹</div>
                                        <div onClick={() => setActivePhoto(p => Math.min(photos.length - 1, p + 1))}
                                            style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", width: 28, height: 28, borderRadius: "50%", background: "rgba(0,0,0,.4)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: 14, fontWeight: 700, userSelect: "none" }}>›</div>
                                        <div style={{ position: "absolute", top: 8, right: 8, background: "rgba(0,0,0,.5)", color: "#fff", fontSize: 10, fontWeight: 600, padding: "2px 8px", borderRadius: 10 }}>
                                            {activePhoto + 1} / {photos.length}
                                        </div>
                                    </>
                                )}
                            </>
                        ) : (
                            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                                <span style={{ fontSize: 48, opacity: .3 }}>🏠</span>
                            </div>
                        )}
                    </div>

                    {/* Size */}
                    <div style={CARD}>
                        <SHdr t="Size" ic="Home" />
                        <Row idx={0} label="Bedrooms"     value={listing.bedroom} />
                        <Row idx={1} label="Full Baths"   value={listing.bathsFull} />
                        <Row idx={2} label="Partial Baths" value={listing.bathsPartial} />
                        <Row idx={3} label="Square Feet"  value={listing.sqFeetInteriorDisplay} />
                        <Row idx={4} label="Lot Size"     value={listing.lotSizeDisplay} />
                        <Row idx={5} label="Acres"        value={listing.lotAcreage} last />
                    </div>

                    {/* Financial */}
                    <div style={CARD}>
                        <SHdr t="Financial" ic="DollarSign" />
                        <Row idx={0} label="Price"          value={listing.price} />
                        <Row idx={1} label="Price / Sq Ft"  value={listing.sqFootAveragePrice} />
                        <Row idx={2} label="Monthly Fees"   value={listing.monthlyCCMaintenance} />
                        <Row idx={3} label="Monthly Tax"    value={listing.realEstateTaxMonthly} />
                        <Row idx={4} label="Annual Tax"     value={listing.realEstateTaxAnnual} last />
                    </div>

                    {/* Details */}
                    <div style={CARD}>
                        <SHdr t="Details" ic="Tag" />
                        <Row idx={0} label="Type"         value={listing.decodePropertyType} />
                        <Row idx={1} label="Year Built"   value={listing.builtYear} />
                        <Row idx={2} label="MLS #"        value={listing.idMLS} />
                        <Row idx={3} label="Web ID"       value={listing.idWeb} />
                        <Row idx={4} label="Days Posted"  value={listing.daysOnMarket != null ? String(listing.daysOnMarket) : null} />
                        <Row idx={5} label="Date Added"   value={listing.dateAdded} last />
                    </div>

                    {/* Agent / Brokerage */}
                    <div style={CARD}>
                        <SHdr t={listing.advertiserName ?? "Listed By"} ic="Users" />
                        {agents.length > 0
                            ? agents.map((a, i) => (
                                <div key={i} style={{ padding: "0 16px", minHeight: 42, display: "flex", alignItems: "center", background: i % 2 ? "#f9fafb" : "#fff", borderBottom: i < agents.length - 1 ? "1px solid #e5e7eb" : "none", fontSize: 13, color: "#64748b" }}>
                                    {a}
                                </div>
                            ))
                            : <Row idx={0} label="Brokerage" value={listing.advertiserName} last />
                        }
                    </div>

                    {/* Description — spans 2 cols */}
                    <div style={{ gridColumn: "span 2", ...CARD }}>
                        <SHdr t="Description" ic="List" />
                        <div style={{ padding: "14px 16px", fontSize: 12.5, color: TXT, lineHeight: 1.7 }}>
                            {listing.commentsLong ?? listing.commentsShort ?? "No description available."}
                        </div>
                    </div>

                    {/* Status flags — only if present */}
                    {listing.statusFlags && listing.statusFlags.length > 0 && (
                        <div style={CARD}>
                            <SHdr t="Status Flags" ic="Sparkles" />
                            <div style={{ padding: "14px 16px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 12px" }}>
                                {listing.statusFlags.map((f, i) => (
                                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: TXT }}>
                                        <div style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--primary, #5a52e0)", flexShrink: 0 }} />
                                        {f}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                </div>
            </div>
        </div>
    );
}
