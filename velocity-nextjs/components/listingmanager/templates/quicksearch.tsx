import React from "react";

import {
	Autocomplete,
	AutocompleteItem
} from "@nextui-org/react";

import {
	MagnifyingGlassIcon
} from "@heroicons/react/24/outline";

const QuickSearch = () => {

	const quickSearchOptions = [
		{
			id: "0",
			Name: "Test 1"
		}
	];

	return (
		<Autocomplete
			label=""
			aria-label="Search"
			variant="bordered"
			labelPlacement="outside"
			placeholder="Location, Address, Zip, ID"
			radius="none"
			classNames={{
				listboxWrapper: "left-0 text-xs",
				selectorButton: "hidden",
				base: ""
			}}
			startContent={<MagnifyingGlassIcon className="w-4 text-textGray" />}
			// inputProps={{
			// 	classNames: NextUIInputStyles
			// }}
			isClearable={false}
		>
			{quickSearchOptions?.map(data => (
				<AutocompleteItem key={data.id} value={data.Name}>
					{data.Name}
				</AutocompleteItem>
			))}
		</Autocomplete>
	);
};

export default QuickSearch;
