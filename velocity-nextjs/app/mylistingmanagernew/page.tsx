import type { Metadata } from "next";
import { Suspense } from "react";
import MyListingsPage from "@/components/listings/MyListingsPage";

export const metadata: Metadata = { title: "My Listings" };

export default function MyListingsRoute() {
    return <Suspense><MyListingsPage /></Suspense>;
}
