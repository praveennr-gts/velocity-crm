import { Metadata } from "next";
import Duplicates from "@/components/crm/pages/Duplicates";

export const metadata: Metadata = { title: "Duplicates" };

export default function DuplicatesPage() {
	return <Duplicates />;
}
