import {myMLSData } from "@/interfaces/components/MlsIntegration/IGetMLSByWebsiteId";

export const MlsIntegrationHandlerGetMlsByWebsiteId = async (
	idWebsite: number | undefined
): Promise<myMLSData | null> => {

	try {
		const queryString = "?idWebsite=" + idWebsite;

		const response = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/MLS/GetMLSByWebsiteId${queryString}`);

		const responseRaw = await response.text(),
			mlsDataResponse: myMLSData = JSON.parse(responseRaw);

		return mlsDataResponse;
	}
	catch (error) {
		console.log("MlsIntegrationHandlerGetMlsByWebsiteId error: ", error);
		return null;
	}
};
