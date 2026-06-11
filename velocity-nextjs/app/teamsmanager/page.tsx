import { Metadata } from "next";
import TeamsManagerPage from "@/components/teamsmanager/TeamsManagerPage";

export const metadata: Metadata = { title: "Teams Manager" };

export default function TeamsManagerRoute() {
	return <TeamsManagerPage />;
}
