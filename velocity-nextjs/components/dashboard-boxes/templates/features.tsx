"use client";

import { useTheme } from "next-themes";
import React from "react";
import { getCheckMarkColor } from "../utils/colors";
import {
	CheckIcon
} from "@heroicons/react/20/solid";

const Features = (
	props: {
		features: string[];
		type: "agent-profile" | "agent-website" | "property-website" | "velocity-crm";
	}
) => {

	const { theme } = useTheme();
	const boxBgClassname = theme === "light" ? "bg-indigo-50" : "bg-content2";

	const {
		features,
		type
	} = props;

	const checkMarkColor = getCheckMarkColor(type);

	return (
		<div className={`${boxBgClassname} p-6`}>
			<ul>
				{features.map((feature, index) => (
					<li className="flex align-middle mb-3" key={type + index}>
						<span className="bg-content1 inline-block w-6 h-6 mr-3">
							<CheckIcon className={`w-4 h-4 ${checkMarkColor} m-1`} />
						</span>
						<p className="inline-block">{feature}</p>
					</li>
				))}
			</ul>
		</div>
	);
};

export default Features;
