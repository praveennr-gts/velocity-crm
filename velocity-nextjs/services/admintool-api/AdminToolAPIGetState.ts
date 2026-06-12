import {
	GetState 
} from "@/interfaces/global/IAdminToolAPI";
// import { AdminToolAPI } from "@/types/BackEndActions";

export const AdminToolAPIGetState = async (
	token: string | null,
	countryName: string | null,
	idAccountGroup: string | null,
	searchTerm: string | null,
): Promise<GetState | null> => {

	try {
		const queryString = countryName + "?idAccountGroup=" + idAccountGroup + "&searchTerm=" + searchTerm;
        
		const getState = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.ADMIN_API_SERVICEPROXY}${process.env.ADMIN_API_GetState}${queryString}`,
			{
				method: "GET",
				headers: token ? {
					"Cookie": `FedAuth=${token}`
				} : {}
			}
		);

		const responsegetStateRaw = await getState.text();
		const responsegetState: GetState = JSON.parse(responsegetStateRaw);
        

		return responsegetState;
	}
	catch (error) {
		console.log("AdminToolAPIGetState error: ", error);
		return null;
	}

};
