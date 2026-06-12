import React from "react";

const Description = (
	props: {
		description: string;
	}
) => {

	const {
		description
	} = props;

	return (
		<p className="p-6 text-center min-h-20 flex items-center justify-center">
			{description}
		</p>
	);
};

export default Description;
