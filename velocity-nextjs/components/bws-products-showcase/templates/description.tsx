import React from "react";

const Description = (
	props: {
		description: string;
        isHelpModal: boolean;
	}
) => {

	const {
		description,
		isHelpModal
	} = props;

	const descriptionCss = isHelpModal ? "text-[#888]": "text-[#ccc]";

	return (
		<p className={ `px-3 pt-7 pb-4 text-justify min-h-16 flex items-start ${descriptionCss} `}>
			{description}
		</p>
	);
};

export default Description;
