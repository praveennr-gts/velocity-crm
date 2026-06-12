import React from "react";
import { faSpinner } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

const LoaderIcon = (
	props: {
		size?: string;
		color?: string;
	}
) => {
	const {
		size = "h-4 w-4",
		color = "#707070"
	} = props; 

	return (
		<>
			<FontAwesomeIcon icon={faSpinner} color={color} className={`animate-spin ${size}`} />
		</>
	);
};

export default LoaderIcon;
