import { Metadata } from "next";
import OfficeManagerPage from "@/components/officemanager/OfficeManagerPage";

export const metadata: Metadata = { title: "Office Manager" };

export default function OfficeManagerRoute() {
	return <OfficeManagerPage />;
}
