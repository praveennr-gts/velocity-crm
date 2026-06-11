import React from "react";

const HeaderView = (
	props: {
		Maintitle: String,
		ViewName: String
    }
) => {

	const {
		Maintitle,
		ViewName
	} = props;

	return (
		<div className="flex w-full flex-row items-center justify-between p-5 bg-DarkNavyBlue">
			<h3 className="text-white font-bold text-sm captialize">
				{Maintitle}
			</h3>

			<h3 className="text-white font-bold text-sm captialize">
				{ViewName}
			</h3>
		</div>
	);

};

export default HeaderView;
