import {
	GetCity 
} from "@/interfaces/global/IAdminToolAPI";

export const AdminToolAPIGetCity = async (
	token: string | null,
	countryName: string | null,
	stateName: string | null,
	idAccountGroup: string | null,
	searchTerm: string | null,
): Promise<GetCity | null> => {

	try {
		const queryString = stateName + "&country=" + countryName + "?idAccountGroup=" + idAccountGroup + "&searchTerm=" + searchTerm;
        
		const getCity = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.ADMIN_API_SERVICEPROXY}${process.env.ADMIN_API_GetCity}${queryString}`,
			{
				method: "GET",
				headers: token ? {
					"Cookie": `FedAuth=${token}`
				} : {}
			}
		);

		const responsegetCityRaw = await getCity.text();
		const responsegetCity: GetCity = JSON.parse(responsegetCityRaw);
        

		return responsegetCity;
	}
	catch (error) {
		console.log("AdminToolAPIGetCity error: ", error);
		return null;
	}

};
