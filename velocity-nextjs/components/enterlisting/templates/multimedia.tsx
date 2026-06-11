import React from "react";
import { Input } from "@nextui-org/react";
import { NextUIInputStyles } from "@/components/primitives";

const MultimediaTabContent = (
	props: {
		id: string;
	}
) => {

	const {
		id
	} = props;

	return (
		<div data-id={id} className="flex flex-row pt-5 px-4">
			<div className="w-4/12">
				<Input
					key="outside"
					type="text"
					label="Video URL"
					labelPlacement="outside"
					placeholder="Enter URL"
					classNames={NextUIInputStyles}
				/>
			</div>
			<div className="w-4/12 ml-6">
				<Input
					key="outside"
					type="text"
					label="Virtual Tour URL"
					labelPlacement="outside"
					placeholder="Enter URL"
					classNames={NextUIInputStyles}
				/>
			</div>
			<div className="w-4/12 ml-6">
				<Input
					key="outside"
					type="text"
					label="3D Tour URL"
					labelPlacement="outside"
					placeholder="Enter URL"
					classNames={NextUIInputStyles}
				/>
			</div>
		</div>
	);
};

export default MultimediaTabContent;
