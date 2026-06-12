import React from "react";

const Title = (
	props: {
		title: string;
		count: string;
	}
) => {

	const {
		title,
		count
	} = props;

	return (
		<div className="text-[#58585a] leading-7 mr-3">
			<div className="text-xs capitalize">
				{title}
			</div>
			<div className="text-[22px] font-bold text-right">
				{count}
			</div>
		</div>		
	);
};

export default Title;
