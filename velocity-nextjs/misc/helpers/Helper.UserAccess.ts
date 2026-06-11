import { Data as IContextData } from "@/interfaces/global/IUserContext";

export const isUserAuthorized = function (userContext: IContextData, permissionKey: string): boolean {
	const index = userContext?.contextData?.CurrentContext?.Permissions?.findIndex((permission, _index) => (
		permission === permissionKey
	));
	return index > -1;
};
