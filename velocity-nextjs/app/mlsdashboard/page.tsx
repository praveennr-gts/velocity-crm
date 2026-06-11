import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { options } from "../api/auth/[...nextauth]/options";
import type { Metadata } from "next";

import { IGetMlsStatusList } from "@/interfaces/components/MlsIntegration/IGetMlsStatusList";
import { IGetWebsiteAssociations } from "@/interfaces/components/MlsIntegration/IGetWebsiteAssociations";

import { MlsDashboardHandlerGetWebsiteAssociations } from "@/services/MlsIntegrationHandler/GetWebsiteAssociations";
import { MlsIntegrationHandlerGetMlsStatusList } from "@/services/MlsIntegrationHandler/GetMlsStatusList";

import MlsDashboard from "@/components/mlsdashboard/render";

export const metadata: Metadata = {
	title: "MLS Dashboard"
};

export default async function MlsDashboardPage() {
	const session = await getServerSession(options);

	if (!session) {
		redirect("/api/auth/signin");
	}

	const getWebsiteAssociations: IGetWebsiteAssociations | null = await MlsDashboardHandlerGetWebsiteAssociations(3, "MLSName", "asc", 1, 10);
	const getMlsStatusList = await MlsIntegrationHandlerGetMlsStatusList() as IGetMlsStatusList;

	return (
		<div>
			<MlsDashboard
				getWebsiteAssociations={getWebsiteAssociations}
				getMlsStatusList={getMlsStatusList}
			/>
		</div>
	);
}
