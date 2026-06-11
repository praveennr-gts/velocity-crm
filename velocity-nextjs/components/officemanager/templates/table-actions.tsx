import {
	Button,
	Link
} from "@nextui-org/react";

import {
	PlusIcon
} from "@heroicons/react/24/outline";

import QuickSearch from "./quicksearch";

const TableActions = () => {

	const getTitleSection = () => {
		const PageTitleText = " Offices";
		const titleSection =
			<>
				<h3 className="font-bold text-DarkNavyBlue">
					{PageTitleText}
				</h3>
			</>;
		
		return titleSection;
	};
	

	return (
		<div className="flex flex-row items-center justify-center p-3">
			<div className="w-2/12">
				<QuickSearch />
			</div>

			<div className="text-center w-full">
				{getTitleSection()}
			</div>

			<div>
				<Button color="default" radius="none" size="sm"
					as={Link}
					href="/"
					className="uppercase font-bold text-white bg-LightBlue2 py-1 px-5 tracking-wider rounded">
					Add Office <PlusIcon className="text-white w-4 h-4" />
				</Button>
			</div>
		</div>
	);
};

export default TableActions;
