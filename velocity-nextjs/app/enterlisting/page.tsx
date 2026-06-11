import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { options } from "../api/auth/[...nextauth]/options";
import Enterlisting from "@/components/enterlisting/render";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Enter Listing" };

export default async function EnterListingView() {
	const session = await getServerSession(options);
	if (!session) redirect("/api/auth/signin");

	// Options and amenities are loaded client-side via our .NET API.
	return (
		<Enterlisting
			enterlistingOptions={null}
			amenitiesList={null}
		/>
	);
}
