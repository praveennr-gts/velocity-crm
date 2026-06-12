import React from "react";
import { getProductBgImage } from "../utils/colors";
import { getBorderColor } from "../utils/colors";

const Container = (
	props: {
		type: "brokerage-website" | "agent-website" | "property-website" | "velocity-crm";
        isHelpModal: boolean;
        children: React.ReactNode;
	}
) => {

	const {
		type,
		isHelpModal,
		children
	} = props;

	const bgImage = getProductBgImage(type);
	const borderColor = getBorderColor(type);

	const containerCss = isHelpModal ? `mx-1 rounded-md border ${borderColor}`: "border-r border-r-black bg-no-repeat bg-cover bg-center bg-gradient-to-t";

	return (
		<div className={ `${containerCss} w-full md:w-6/12 lg:w-3/12 text-xs `}
			style={{
				backgroundColor: isHelpModal ? "#262626" : "transparent",
				backgroundImage: isHelpModal
					? "none"
					: `linear-gradient(rgba(0,0,0,0.7), rgba(0,0,0,0.7)), url(${bgImage})`
			}}
		>
			{children}
		</div>
	);
};

export default Container;
