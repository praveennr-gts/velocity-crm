import { Metadata } from "next";
import Contacts from "@/components/crm/pages/Contacts";

export const metadata: Metadata = { title: "Contacts" };

export default function ContactsPage() {
	return <Contacts />;
}
