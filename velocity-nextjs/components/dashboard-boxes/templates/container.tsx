import React from "react";

const Container = (
	props: {
		children: React.ReactNode;
	}
) => {

	const {
		children
	} = props;

	return (
		<div className="bg-content1 w-full md:w-6/12 lg:w-3/12 m-2 border border-gray-300 text-xs">
			{children}
		</div>
	);
};

export default Container;
