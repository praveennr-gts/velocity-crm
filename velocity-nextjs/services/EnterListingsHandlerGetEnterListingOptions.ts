import { IGetEnterListingOptions } from "@/interfaces/components/IEnterListingOptions";

export const EnterListingsHandlerGetEnterListingOptions = async (
    _token: string | null,
): Promise<IGetEnterListingOptions | null> => {
    try {
        const endpoint = process.env.VELOCITY_API_ENDPOINT;
        const apiKey   = process.env.VELOCITY_API_KEY;
        if (!endpoint) throw new Error("VELOCITY_API_ENDPOINT not configured");

        const res = await fetch(`${endpoint}/api/enter-listings/options`, {
            method: "GET",
            headers: {
                "Content-Type": "application/json",
                ...(apiKey ? { "X-Service-Key": apiKey } : {}),
            },
            cache: "no-store",
        });

        if (!res.ok) { console.error("GetEnterListingOptions HTTP error:", res.status); return null; }
        return await res.json() as IGetEnterListingOptions;
    } catch (error) {
        console.error("GetEnterListingOptions error:", error);
        return null;
    }
};
