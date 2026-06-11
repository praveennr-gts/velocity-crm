import { IGetMlsStatusList } from "@/interfaces/components/MlsIntegration/IGetMlsStatusList";

export const MlsIntegrationHandlerGetMlsStatusList = async (): Promise<IGetMlsStatusList | null> => {

	try {
		const mlsStatusResponse = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/MLS/status`);

		const mlsStatusResponseRaw = await mlsStatusResponse.text(),
			mlsStatusList: IGetMlsStatusList = JSON.parse(mlsStatusResponseRaw);

		return mlsStatusList;
	}
	catch (error) {
		console.log("MlsIntegrationHandlerGetMlsByWebsiteId error: ", error);
		return null;
	}
};
