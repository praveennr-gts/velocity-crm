"use client";

import { Data as IContextData } from "@/interfaces/global/IUserContext";
import {
	useAppSelector
} from "@/store/hooks";

const SeeMyPermissions = () => {

	const userContextState = useAppSelector(state => state.userContext) as IContextData;

	if (Object.keys(userContextState).length > 0) {
		return (
			<>
				<h1 className="text-center text-2xl font-semibold mb-4">Permissions</h1>
				{
					userContextState?.contextData?.CurrentContext?.Permissions?.map((permission, index) => (
						<div key={index} className="text-center">
							<p>{permission}</p>
						</div>
					))
				}
			</>
		);
	}
	else {
		return null;
	}

};

export default SeeMyPermissions;
