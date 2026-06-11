import { getServerSession } from "next-auth/next";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { options } from "../api/auth/[...nextauth]/options";
import ListingManager from "@/components/listingmanager/render";

export const metadata: Metadata = { title: "Inactive Listings" };

export default async function InActiveListingManagerView() {
	const session = await getServerSession(options);
	if (!session) redirect("/api/auth/signin");

	// Listing data is fetched client-side via our .NET/ES API.
	return (
		<ListingManager
			ListingType="Inactive"
			ActiveListingsData={null}
			ActiveListingsCount={0}
			InActiveListingsData={null}
			InActiveListingsCount={0}
		/>
	);
}
