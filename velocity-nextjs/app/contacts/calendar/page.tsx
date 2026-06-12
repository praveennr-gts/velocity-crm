import { Metadata } from "next";
import Calendar from "@/components/crm/pages/Calendar";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage() {
	return <Calendar />;
}
