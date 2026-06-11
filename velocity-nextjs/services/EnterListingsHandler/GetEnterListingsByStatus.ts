// GetEnterListingsByStatus — fetches inactive/manually entered listings
// from the Velocity .NET API (/api/enter-listings).

import { IGetEnterListingsByStatus } from "@/interfaces/components/IEnterListingsByStatus";

export const EnterListingsHandlerGetEnterListingsByStatus = async (
    _token: string | null,
    listingStatus: string,
    from: number,
    to: number,
    searchVal: string,
    searchKey: string,
    orderBy: string,
    orderAscending: boolean,
): Promise<IGetEnterListingsByStatus | null> => {
    try {
        const endpoint = process.env.VELOCITY_API_ENDPOINT;
        const apiKey   = process.env.VELOCITY_API_KEY;
        if (!endpoint) throw new Error("VELOCITY_API_ENDPOINT not configured");

        const statusMap: Record<string, number> = {
            "Active": 1, "Inactive": 2, "Pending Review": 3,
            "Under Construction": 4, "Expired": 5,
        };
        const statusInt = statusMap[listingStatus] ?? 2;

        const qs = new URLSearchParams({
            status:         String(statusInt),
            from:           String(from ?? 0),
            to:             String(to ?? 10),
            searchVal:      searchVal ?? "",
            searchKey:      searchKey ?? "",
            orderBy:        orderBy ?? "",
            orderAscending: String(orderAscending ?? false),
        });

        const res = await fetch(`${endpoint}/api/enter-listings?${qs}`, {
            method: "GET",
            headers: {
                "Content-Type": "application/json",
                ...(apiKey ? { "X-Service-Key": apiKey } : {}),
            },
            cache: "no-store",
        });

        if (!res.ok) {
            console.error("GetEnterListingsByStatus HTTP error:", res.status);
            return null;
        }
        return await res.json() as IGetEnterListingsByStatus;
    } catch (error) {
        console.error("GetEnterListingsByStatus error:", error);
        return null;
    }
};
