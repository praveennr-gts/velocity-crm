// ViewMyListings — fetches active/company/sold/MLS/shared listings
// from the Velocity .NET API (/api/legacy/listings).
//
// The response shape is unchanged (IViewMyListings) so all consuming
// components keep working without modification.
//
// Auth: server-to-server call using VELOCITY_API_KEY (never exposed
// to the browser). FedAuth session is used only for user identity
// in the Next.js layer — not forwarded to our backend.

import { IViewMyListings } from "@/interfaces/components/IMyListings";

export const ListingsHandlerViewMyListings = async (
    _token: string | null,   // legacy param — no longer forwarded; kept for API compat
    from: number,
    to: number,
    orderBy: string,
    orderAscending: string,
    includeAdditionalData: boolean,
    view: string = "mine"
): Promise<IViewMyListings | null> => {

    try {
        const endpoint = process.env.VELOCITY_API_ENDPOINT;
        const apiKey   = process.env.VELOCITY_API_KEY;

        if (!endpoint) throw new Error("VELOCITY_API_ENDPOINT not configured");

        const qs = new URLSearchParams({
            view,
            from:                 String(from  ?? 0),
            to:                   String(to    ?? 10),
            orderBy:              orderBy       ?? "Price",
            orderAscending:       orderAscending ?? "false",
            includeAdditionalData:String(includeAdditionalData ?? true),
        });

        const res = await fetch(`${endpoint}/api/legacy/listings?${qs}`, {
            method:  "GET",
            headers: {
                "Content-Type": "application/json",
                ...(apiKey ? { "X-Service-Key": apiKey } : {}),
            },
            // Server-side only — no browser caching
            cache: "no-store",
        });

        if (!res.ok) {
            console.error("ViewMyListings HTTP error:", res.status, await res.text());
            return null;
        }

        const data: IViewMyListings = await res.json();
        return data;
    } catch (error) {
        console.error("ListingsHandlerViewMyListings error:", error);
        return null;
    }
};
