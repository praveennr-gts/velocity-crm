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
		const PageTitleText = " Teams";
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
				<Button color="default" radius="sm" size="sm"
					as={Link}
					href="/"					
					className="uppercase font-semibold text-white text-[10px] bg-[#92a1c1] py-[5px] px-[10px] rounded-sm min-w-92 h-[26px]">
					Add Team <PlusIcon className="text-white w-[12px] h-[12px]" />
				</Button>
			</div>
		</div>
	);
};

export default TableActions;
