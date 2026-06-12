import React from "react";
import {
	PlusCircleIcon
} from "@heroicons/react/20/solid";

const FloorplanTabContent = (
	props: {
		id: string;
	}
) => {

	const {
		id
	} = props;

	const fileTypeDescription = "Maximum upload file size: 20MB.";

	return (
		<div data-id={id} className="pt-5 px-4">
			<div className="text-center bg-white border-2 border-gray-400 border-dashed text-xs p-9 text-gray-600">
				<p className="mb-2.5">Drag and Drop Image to Upload</p>
				<PlusCircleIcon className="inline-block mb-2.5 w-6 h-6 text-black/70" />
				<p className="mb-2.5">{fileTypeDescription}</p>
				<input className="js-select-image hide hidden" multiple name="file" type="file" accept="image/jpeg, image/gif, image/png, image/bmp" />
			</div>
		</div>
	);
};

export default FloorplanTabContent;
