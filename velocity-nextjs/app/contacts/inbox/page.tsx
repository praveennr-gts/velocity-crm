import { Metadata } from "next";
import Inbox from "@/components/crm/pages/Inbox";

export const metadata: Metadata = { title: "Inbox" };

export default function InboxPage() {
	return <Inbox />;
}
