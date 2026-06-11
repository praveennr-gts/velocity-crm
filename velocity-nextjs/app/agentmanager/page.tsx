import { Metadata } from "next";
import AgentManagerPage from "@/components/agentmanager/AgentManagerPage";

export const metadata: Metadata = { title: "Agent Manager" };

export default function AgentManagerRoute() {
	return <AgentManagerPage />;
}
