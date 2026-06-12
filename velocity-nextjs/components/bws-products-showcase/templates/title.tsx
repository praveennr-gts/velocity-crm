import React from "react";
import { getTitleBgColor } from "../utils/colors";

const Title = (
	props: {
		title: string;
		type: "brokerage-website" | "agent-website" | "property-website" | "velocity-crm";
	}
) => {

	const {
		title,
		type
	} = props;

	const bgColor = getTitleBgColor(type);

	return (
		<h4 className={`text-white uppercase font-bold h-9 leading-9 text-center ${bgColor}` }>
			{title}
		</h4>
	);
};

export default Title;
