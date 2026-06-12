import { IGetWebsiteAssociations } from "@/interfaces/components/MlsIntegration/IGetWebsiteAssociations";

export const MlsDashboardHandlerGetWebsiteAssociations = async (
	IdApprovalStatus: number,
	SortBy: string,
	SortOrder: string,
	PageNumber: number,
	PageSize: number
): Promise<IGetWebsiteAssociations | null> => {

	try {

		const queryString = "IdApprovalStatus=" + IdApprovalStatus + "&SortBy=" + SortBy + "&SortOrder=" + SortOrder + "&PageNumber=" + PageNumber + "&PageSize=" + PageSize;

		const response = await fetch(
			// "https://api-stg.admintool.gabriels.net/api/MLS/GetMLSByWebsiteId?idWebsite=5000");
			`${process.env.ADMIN_API_ENDPOINT}/api/MLS/GetWebsiteAssociations?`+ queryString);

		const responseRaw = await response.text();

		const mlsWebsiteAssociationsResponse: IGetWebsiteAssociations = JSON.parse(responseRaw);

		// console.log("mlsWebsiteAssociationsResponse = ", mlsWebsiteAssociationsResponse);

		return mlsWebsiteAssociationsResponse;
	}
	catch (error) {
		console.log("MlsIntegrationHandlerGetWebsiteAssociations error: ", error);
		return null;
	}

};
