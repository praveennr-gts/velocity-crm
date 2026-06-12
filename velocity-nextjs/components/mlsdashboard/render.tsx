"use client";

import { IGetMlsStatusList } from "@/interfaces/components/MlsIntegration/IGetMlsStatusList";
import MlsDashboardTable from "./templates/table";

export default function MlsDashboardRender ({
	getWebsiteAssociations,
	getMlsStatusList
}: {
	getWebsiteAssociations: any,
	getMlsStatusList: IGetMlsStatusList
}) {

	return (
		<section>
			<div className="flex w-full flex-row items-center justify-between p-5 bg-DarkNavyBlue">
				<h3 className="text-white font-bold text-sm capitalize">
					MLS Dashboard
				</h3>
			</div>

			<div className="px-[15px]">
				<MlsDashboardTable 
					getWebsiteAssociations={getWebsiteAssociations}
					getMlsStatusList={getMlsStatusList}
				/>
			</div>
		</section>
	);
}
