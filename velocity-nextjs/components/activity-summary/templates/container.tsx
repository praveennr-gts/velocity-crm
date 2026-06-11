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
		<div className="flex w-full justify-between items-center md:w-6/12 lg:w-3/12 lg:mr-6 lg:last:mr-0 bg-white border border-[#ccc] text-xs h-16 rounded">
			{children}
		</div>
	);
};

export default Container;
