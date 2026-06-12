"use client";

import AgentManagerTable from "./templates/table";

export default function AgentManagerRender ({
	getIdWebsite,
	getAgentsData
}: {
    getIdWebsite: any
	getAgentsData: any
}) {

	return (
		<section>
			<div className="flex w-full flex-row items-center justify-between p-5 bg-DarkNavyBlue">
				<h3 className="text-white font-bold text-sm capitalize">
                    Agent Management
				</h3>

				<h3 className="text-white font-bold text-sm capitalize">
                    Agent Results
				</h3>
			</div>
			<div>
				<AgentManagerTable
					getIdWebsite={getIdWebsite}
					getAgentsData={getAgentsData}
				/>
			</div>
		</section>
	);
}
