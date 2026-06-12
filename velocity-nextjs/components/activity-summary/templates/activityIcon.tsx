import React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { IconProp } from "@fortawesome/fontawesome-svg-core";

const ActivityIcon = (
	props: {
		activityIcon: IconProp;
		bgColor: string;
	}
) => {

	const {
		activityIcon,
		bgColor
	} = props;

	return (
		<div className={ `${bgColor} w-10 h-16 flex justify-center items-center rounded-tl rounded-bl rounded-r-none`}>
			<FontAwesomeIcon icon={activityIcon} style={{
				fontSize: "20px", color: "white"
			}} />
		</div>
	);
};

export default ActivityIcon;
