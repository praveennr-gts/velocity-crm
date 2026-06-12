import { Metadata } from "next";
import ListingDetailPage from "@/components/listings/ListingDetailPage";

export const metadata: Metadata = { title: "Listing Detail" };

export default function ListingDetailRoute({ params }: { params: { id: string } }) {
    return <ListingDetailPage id={decodeURIComponent(params.id)} />;
}
