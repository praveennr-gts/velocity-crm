import { Button } from "@nextui-org/react";
import React from "react";
import { getButtonColor } from "../utils/colors";

const ButtonRender = (
	props: {
		text: string;
		type: "brokerage-website" | "agent-website" | "property-website" | "velocity-crm";
	}
) => {

	const {
		text,
		type
	} = props;

	const buttonColor = getButtonColor(type);

	return (
		<div className="text-center mb-7 mt-0">
			<Button className={` bg-black border border-solid w-28 h-7 hover:text-black hover:transition-all uppercase text-[10px] font-bold rounded ${buttonColor}`  }
				type="submit">
				{text}
			</Button>
		</div>
	);
};

export default ButtonRender;
