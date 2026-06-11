import { Metadata } from "next";
import ContactDetail from "@/components/crm/pages/ContactDetail";

export const metadata: Metadata = { title: "Contact" };

export default function ContactDetailPage() {
	return <ContactDetail />;
}
