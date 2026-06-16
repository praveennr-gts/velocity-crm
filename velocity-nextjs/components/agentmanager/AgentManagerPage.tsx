"use client";

import { useState, useEffect } from "react";
import { useAppSelector } from "@/store/hooks";
import AgentManagerRender from "./render";
import { IAgentManager } from "@/interfaces/components/AgentManager/IAgentManager";

const EMPTY_DATA: IAgentManager = { totalCount: 0, searchAgents: [] };

export default function AgentManagerPage() {
	const userDetail = useAppSelector((s: any) => s.userDetail);
	const idWebsite  = userDetail?.user?.IdWebsite;

	const [agentsData, setAgentsData] = useState<IAgentManager>(EMPTY_DATA);

	useEffect(() => {
		if (!idWebsite) return;

		fetch("/api/agentmanager/getAgentsBySearch", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				IdWebsite:   idWebsite,
				SearchTerm:  "agentName",
				SearchValue: "",
				SortBy:      "AgentName",
				SortOrder:   "asc",
				PageNumber:  1,
				PageSize:    10,
				ShowAll:     "All Agents",
			}),
		})
			.then((r) => r.json())
			.then((result) => setAgentsData(result?.data ?? EMPTY_DATA))
			.catch(() => setAgentsData(EMPTY_DATA));
	}, [idWebsite]);

	return (
		<AgentManagerRender
			getIdWebsite={idWebsite}
			getAgentsData={agentsData}
		/>
	);
}
