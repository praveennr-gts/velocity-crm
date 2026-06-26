"use client";
import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { vDotnetApi } from "@/lib/crm/client";
import { VSpinner, VPagination, VBadge, VEmpty } from "@/components/ui";
import { ListingsToolbar, type RangeVal } from "@/components/crm/pages/ListingsToolbar";

const PAGE_SIZE = 20;

const VIEWS = [
    { key: "mine", label: "My Listings" },
    { key: "mls",  label: "MLS"         },
];

interface Listing {
    idListing: string;
    idMLS: string | null;
    address: string;
    addrCity: string | null;
    addrState: string | null;
    price: string | null;
    priceLocal: number | null;
    bedroom: string | null;
    bathsFull: string | null;
    propertyThumbnail: string | null;
    decodeMarketStatus: string | null;
    decodePropertyType: string | null;
    daysOnMarket: number | null;
    sqFeetInteriorDisplay: string | null;
}

const statusVariant = (s: string | null): "success" | "warning" | "danger" | "default" => {
    if (!s) return "default";
    const l = s.toLowerCase();
    if (l.includes("active") || l.includes("available")) return "success";
    if (l.includes("contract")) return "warning";
    if (l.includes("sold") || l.includes("closed") || l.includes("rented")) return "danger";
    return "default";
};

export default function MyListingsPage() {
    const searchParams = useSearchParams();
    const [view, setView]       = useState(() => {
        const v = searchParams.get('view');
        return v === 'mls' ? 'mls' : 'mine';
    });
    const [search, setSearch]   = useState("");
    const [status, setStatus]   = useState("");
    const [page, setPage]       = useState(1);
    const [listings, setListings] = useState<Listing[]>([]);
    const [total, setTotal]     = useState(0);
    const [loading, setLoading] = useState(false);
    const [error, setError]     = useState<string | null>(null);
    const router = useRouter();
    const [statusOptions, setStatusOptions] = useState<string[]>([]);

    // ── Filter state (owned here, passed to ListingsToolbar) ──────────────
    const [listingLocations, setListingLocations] = useState<string[]>([]);
    // regionFilters: chip displayName → "es.field:value" — used for proper ES region filtering
    const [regionFilters, setRegionFilters] = useState<Record<string, string>>({});
    const [priceF,     setPriceF]     = useState<RangeVal>("");
    const [bedsF,      setBedsF]      = useState("");
    const [bathsF,     setBathsF]     = useState("");
    const [typeF,      setTypeF]      = useState<string[]>([]);
    const [sqftF,      setSqftF]      = useState<RangeVal>("");
    const [amenitiesF, setAmenitiesF] = useState<string[]>([]);
    const [acresF,     setAcresF]     = useState<RangeVal>("");

    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

    useEffect(() => {
        vDotnetApi.getListingSearchFilters().then((f: any) => {
            setStatusOptions(f?.marketStatuses ?? []);
        }).catch(() => {});
    }, []);

    const fetchListings = useCallback(async (v = view, q = search, s = status, pg = page, pF = priceF, bF = bedsF, btF = bathsF, sqF = sqftF, locs = listingLocations, regFilters = regionFilters, tF = typeF, amF = amenitiesF, acF = acresF) => {
        setLoading(true); setError(null);
        try {
            const from = (pg - 1) * PAGE_SIZE;
            const params: any = { view: v, from, to: from + PAGE_SIZE };
            if (q) params.keyword = q;
            // Location chips: use proper ES region filter when regionFilter is available,
            // otherwise fall back to keyword search on the display name.
            if (locs.length > 0) {
                const regionFilterValues = locs
                    .map(loc => regFilters[loc])
                    .filter(Boolean);
                if (regionFilterValues.length > 0) {
                    params.location = regionFilterValues.join(";");
                } else if (!q) {
                    params.keyword = locs[0]; // fallback for chips without regionFilter
                }
            }
            if (s)              params.status   = s;
            if (bF)             params.beds     = parseInt(bF);
            if (pF && typeof pF === "object") {
                if (pF.min) params.priceMin = pF.min;
                if (pF.max) params.priceMax = pF.max;
            }
            if (sqF && typeof sqF === "object") {
                if ((sqF as any).min) params.sqftMin = (sqF as any).min;
                if ((sqF as any).max) params.sqftMax = (sqF as any).max;
            }
            if (acF && typeof acF === "object") {
                if ((acF as any).min) params.acresMin = (acF as any).min;
                if ((acF as any).max) params.acresMax = (acF as any).max;
            }
            if (btF) params.bathsMin = parseInt(btF);
            if (tF && tF.length > 0) params.propertyType = tF[0];
            if (amF && amF.length > 0) params.amenities = amF.join(",");
            const res = await vDotnetApi.getListings(params);
            const d = (res as any)?.data;
            setListings((d?.listings ?? []) as Listing[]);
            setTotal(d?.totalListingCount ?? 0);
        } catch (e: any) {
            setError(e?.message ?? "Failed to load listings");
        } finally {
            setLoading(false);
        }
    }, [view, search, status, page, priceF, bedsF, bathsF, sqftF, listingLocations, regionFilters, typeF, amenitiesF, acresF]);

    useEffect(() => { setPage(1); setSearch(""); setStatus(""); fetchListings(view, "", "", 1); }, [view]);
    useEffect(() => { fetchListings(view, search, status, page); }, [page]);
    useEffect(() => { setPage(1); fetchListings(view, search, status, 1, priceF, bedsF, bathsF, sqftF, listingLocations, regionFilters, typeF, amenitiesF, acresF); }, [status, priceF, bedsF, bathsF, sqftF, typeF, amenitiesF, acresF]);
    // Re-fetch when location chips change — use proper region ES filter when available
    useEffect(() => { setPage(1); fetchListings(view, search, status, 1, priceF, bedsF, bathsF, sqftF, listingLocations, regionFilters, typeF, amenitiesF, acresF); }, [listingLocations, regionFilters]);

    const handleSearch = useCallback(() => { setPage(1); fetchListings(view, search, status, 1); }, [view, search, status]);

    return (
        <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 85px)", overflow: "hidden" }}>

                {/* ── Filter toolbar (exact legacy ListingsToolbar) ── */}
                <Suspense fallback={null}>
                    <ListingsToolbar
                        listingLocations={listingLocations}
                        setListingLocations={(locs: string[]) => {
                            // When chips are removed, clean up their regionFilters too
                            setListingLocations(locs);
                            setRegionFilters(prev => {
                                const next = { ...prev };
                                Object.keys(next).forEach(k => { if (!locs.includes(k)) delete next[k]; });
                                return next;
                            });
                        }}
                        onLocationRegionFilter={(displayName: string, regionFilter: string) => {
                            setRegionFilters(prev => ({ ...prev, [displayName]: regionFilter }));
                        }}
                        priceF={priceF} setPriceF={setPriceF}
                        bedsF={bedsF}   setBedsF={setBedsF}
                        bathsF={bathsF} setBathsF={setBathsF}
                        typeF={typeF}   setTypeF={setTypeF}
                        sqftF={sqftF}   setSqftF={setSqftF}
                        amenitiesF={amenitiesF} setAmenitiesF={setAmenitiesF}
                        acresF={acresF} setAcresF={setAcresF}
                    />
                </Suspense>

                {/* ── Tab bar ── */}
                <div style={{ display: "flex", alignItems: "center", padding: "0 24px", background: "#eef1f6", borderBottom: "1px solid #d5d9e2", flexShrink: 0, minHeight: 48 }}>
                    <div style={{ display: "flex" }}>
                        {VIEWS.map(v => (
                            <button key={v.key} onClick={() => setView(v.key)} style={{
                                height: 48, padding: "0 18px", border: "none", cursor: "pointer",
                                background: "transparent", fontSize: 12, fontWeight: 600,
                                color: view === v.key ? "#5a52e0" : "#64748b",
                                borderBottom: view === v.key ? "2px solid #5a52e0" : "2px solid transparent",
                                transition: "all .15s", whiteSpace: "nowrap",
                            }}>{v.label}</button>
                        ))}
                    </div>

                    <div style={{ flex: 1, textAlign: "center" }}>
                        {!loading && (
                            <span style={{ fontSize: 13, fontWeight: 600, color: "#94a3b8" }}>
                                {total.toLocaleString()} Listing{total !== 1 ? "s" : ""}
                            </span>
                        )}
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <select value={status} onChange={e => setStatus(e.target.value)} style={{
                            height: 32, padding: "0 10px", fontSize: 12, border: "1px solid #d5d9e2",
                            borderRadius: 6, background: status ? "#f0f3ff" : "#fff",
                            color: status ? "#5a52e0" : "#64748b", fontWeight: status ? 600 : 400,
                            cursor: "pointer", outline: "none", minWidth: 140,
                        }}>
                            <option value="">All Statuses</option>
                            {statusOptions.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <input
                            type="text" placeholder="Search address, MLS#…" value={search}
                            onChange={e => setSearch(e.target.value)}
                            onKeyDown={e => e.key === "Enter" && handleSearch()}
                            style={{ height: 32, padding: "0 10px", fontSize: 12, border: "1px solid #d5d9e2", borderRadius: 6, outline: "none", width: 200 }}
                        />
                        <button onClick={handleSearch} style={{ height: 32, padding: "0 12px", fontSize: 12, fontWeight: 600, border: "1px solid #d5d9e2", borderRadius: 6, cursor: "pointer", background: "#fff", color: "#334155" }}>Search</button>
                        <button onClick={() => router.push("/enterlisting")} style={{ height: 32, padding: "0 14px", fontSize: 12, fontWeight: 600, border: "none", borderRadius: 6, cursor: "pointer", background: "#5a52e0", color: "#fff" }}>+ Add</button>
                    </div>
                </div>

                {/* ── Listings table ── */}
                <div style={{ flex: 1, overflow: "auto" }}>
                    {loading ? (
                        <div style={{ display: "flex", justifyContent: "center", padding: 60 }}><VSpinner size={32} /></div>
                    ) : error ? (
                        <VEmpty title="Error loading listings" subtitle={error} />
                    ) : listings.length === 0 ? (
                        <VEmpty title="No listings found" subtitle={status ? `No ${status.toLowerCase()} listings.` : `No ${VIEWS.find(v => v.key === view)?.label.toLowerCase()} listings yet.`} />
                    ) : (
                        <table style={{ width: "100%", borderCollapse: "collapse" }}>
                            <thead>
                                <tr style={{ background: "#eef1f6", borderBottom: "1px solid #d5d9e2" }}>
                                    {["", "Address", "MLS #", "Price", "Beds / Baths", "Sq Ft", "Type", "Status", ""].map((h, i) => (
                                        <th key={i} style={{ padding: "10px 16px", fontSize: 11, fontWeight: 700, color: "#64748b", textAlign: i === 0 ? "center" : "left", whiteSpace: "nowrap", letterSpacing: ".3px", textTransform: "uppercase" }}>{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {listings.map((l, i) => (
                                    <tr key={l.idListing}
                                        style={{ borderBottom: "1px solid #e8eaef", background: i % 2 === 0 ? "#fff" : "#fafafa", cursor: "pointer", transition: "background .1s" }}
                                        onMouseEnter={e => (e.currentTarget.style.background = "#f0f3ff")}
                                        onMouseLeave={e => (e.currentTarget.style.background = i % 2 === 0 ? "#fff" : "#fafafa")}
                                        onClick={() => router.push(`/listings/${encodeURIComponent(l.idListing)}`)}
                                    >
                                        <td style={{ padding: "8px 16px", width: 60 }}>
                                            {l.propertyThumbnail ? (
                                                <img src={l.propertyThumbnail} alt="" style={{ width: 52, height: 40, objectFit: "cover", borderRadius: 4 }} onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
                                            ) : (
                                                <div style={{ width: 52, height: 40, background: "#e2e8f0", borderRadius: 4, display: "flex", alignItems: "center", justifyContent: "center" }}>🏠</div>
                                            )}
                                        </td>
                                        <td style={{ padding: "8px 16px", maxWidth: 300 }}>
                                            <div style={{ fontSize: 13, fontWeight: 600, color: "#1e293b", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{l.address || "—"}</div>
                                            <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>{[l.addrCity, l.addrState].filter(Boolean).join(", ")}</div>
                                        </td>
                                        <td style={{ padding: "8px 16px", fontSize: 12, color: "#64748b", whiteSpace: "nowrap" }}>{l.idMLS || "—"}</td>
                                        <td style={{ padding: "8px 16px", fontSize: 13, fontWeight: 600, color: "#334155", whiteSpace: "nowrap" }}>{l.price || "—"}</td>
                                        <td style={{ padding: "8px 16px", fontSize: 12, color: "#334155", whiteSpace: "nowrap" }}>{l.bedroom ? `${l.bedroom} bd` : "—"}{l.bathsFull ? ` / ${l.bathsFull} ba` : ""}</td>
                                        <td style={{ padding: "8px 16px", fontSize: 12, color: "#64748b", whiteSpace: "nowrap" }}>{l.sqFeetInteriorDisplay || "—"}</td>
                                        <td style={{ padding: "8px 16px", fontSize: 12, color: "#64748b", whiteSpace: "nowrap" }}>{l.decodePropertyType || "—"}</td>
                                        <td style={{ padding: "8px 16px" }}>
                                            <VBadge variant={statusVariant(l.decodeMarketStatus)}>{l.decodeMarketStatus || "—"}</VBadge>
                                        </td>
                                        <td style={{ padding: "8px 16px" }} onClick={e => e.stopPropagation()}>
                                            <button onClick={() => router.push(`/listings/${encodeURIComponent(l.idListing)}`)} style={{ fontSize: 11, fontWeight: 600, padding: "4px 10px", border: "1px solid #d5d9e2", borderRadius: 5, cursor: "pointer", background: "#fff", color: "#334155" }}>View</button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>

                {totalPages > 1 && (
                    <div style={{ borderTop: "1px solid #d5d9e2", padding: "6px 24px", display: "flex", justifyContent: "center", background: "#eef1f6", flexShrink: 0 }}>
                        <VPagination page={page} totalPages={totalPages} onPage={p => setPage(p)} />
                    </div>
                )}
            </div>
    );
}
