import { IGetAmenities } from "@/interfaces/components/IGetAmenities";

export const EnterListingsHandlerGetAmenities = async (
    _token: string | null,
    idListing: string,
): Promise<IGetAmenities | null> => {
    try {
        const endpoint = process.env.VELOCITY_API_ENDPOINT;
        const apiKey   = process.env.VELOCITY_API_KEY;
        if (!endpoint) throw new Error("VELOCITY_API_ENDPOINT not configured");

        const qs = idListing ? `?listingId=${encodeURIComponent(idListing)}` : "";
        const res = await fetch(`${endpoint}/api/enter-listings/amenities${qs}`, {
            method: "GET",
            headers: {
                "Content-Type": "application/json",
                ...(apiKey ? { "X-Service-Key": apiKey } : {}),
            },
            cache: "no-store",
        });

        if (!res.ok) { console.error("GetAmenities HTTP error:", res.status); return null; }
        return await res.json() as IGetAmenities;
    } catch (error) {
        console.error("GetAmenities error:", error);
        return null;
    }
};
