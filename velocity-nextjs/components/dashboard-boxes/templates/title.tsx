import React from "react";
import { getBorderColor } from "../utils/colors";

const Title = (
	props: {
		title: string;
		type: "agent-profile" | "agent-website" | "property-website" | "velocity-crm";
	}
) => {

	const {
		title,
		type
	} = props;

	const borderColor = getBorderColor(type);

	return (
		<h4 className={`text-foreground font-bold p-3 pl-5 bg-content2 border-b-8 ${borderColor}`}>
			{title}
		</h4>
	);
};

export default Title;
