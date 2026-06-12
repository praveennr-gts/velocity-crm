import {
	GetNeighborhood 
} from "@/interfaces/global/IAdminToolAPI";

export const AdminToolAPIGetNeighborhood = async (
	token: string | null,
	countryName: string | null,
	stateName: string | null,
	CityName: string | null,
	idAccountGroup: string | null,
	searchTerm: string | null,
): Promise<GetNeighborhood | null> => {

	try {
		const queryString = CityName + "&state=" + stateName + "&country=" + countryName + "?idAccountGroup=" + idAccountGroup + "&searchTerm=" + searchTerm;
        
		const getNeighborhood = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.ADMIN_API_SERVICEPROXY}${process.env.ADMIN_API_GetNeighborhood}${queryString}`,
			{
				method: "GET",
				headers: token ? {
					"Cookie": `FedAuth=${token}`
				} : {}
			}
		);

		const responsegetNeighborhoodRaw = await getNeighborhood.text();
		const responsegetNeighborhood: GetNeighborhood = JSON.parse(responsegetNeighborhoodRaw);
        

		return responsegetNeighborhood;
	}
	catch (error) {
		console.log("AdminToolAPIGetNeighborhood error: ", error);
		return null;
	}

};
