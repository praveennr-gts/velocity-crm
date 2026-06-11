import { Button } from "@nextui-org/react";
import React from "react";
import { getButtonBgColor } from "../utils/colors";
import { isUserAuthorized } from "@/misc/helpers/Helper.UserAccess";
import { useAppSelector } from "@/store/hooks";
import { Data as IContextData } from "@/interfaces/global/IUserContext";

const ButtonRender = (
	props: {
		text: string;
		type: "agent-profile" | "agent-website" | "property-website" | "velocity-crm";
		permission?: string;
	}
) => {

	const {
		text,
		type,
		permission
	} = props;

	const bgColor = getButtonBgColor(type);

	const userContextState = useAppSelector(state => state.userContext) as IContextData;
	const isUserHasAccess = function (permissionKey: string | undefined): boolean {
		if (!permissionKey) {
			return true;
		}

		if (permissionKey === "coming-soon") {
			return false;
		}

		return isUserAuthorized(userContextState, permissionKey);
	};

	return (
		<div className="text-center mb-5 mt-14">
			<Button className={`${bgColor} w-44 ${isUserHasAccess(permission) ? "" : "pointer-events-none"}`} radius="sm" type="submit" variant="solid" color="primary">
				{
					isUserHasAccess(permission) ? text : "Coming Soon"
				}
			</Button>
		</div>
	);
};

export default ButtonRender;
