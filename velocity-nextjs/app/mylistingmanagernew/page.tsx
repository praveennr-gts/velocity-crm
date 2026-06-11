import type { Metadata } from "next";
import MyListingsPage from "@/components/listings/MyListingsPage";

export const metadata: Metadata = { title: "My Listings" };

export default function MyListingsRoute() {
    return <MyListingsPage />;
}
