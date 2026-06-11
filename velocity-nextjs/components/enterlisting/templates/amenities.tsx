"use Client";

import { NextUIInputStyles } from "@/components/primitives";
import {
	Input, Autocomplete, AutocompleteItem, Checkbox
} from "@nextui-org/react";
import React from "react";

import { useAppSelector } from "@/store/hooks";
import { EnterListingOptions } from "@/interfaces/components/IEnterListingOptions";
import { AmenitiesList } from "@/interfaces/components/IGetAmenities";


const AmenitiesTabContent = (
	props: {
		id: string;
	}
) => {

	const {
		id
	} = props;

	const enterListingOptions = useAppSelector(state => state.enterlistingsOptions) as EnterListingOptions;
	const amenitiesList = useAppSelector(state => state.amenitiesList) as AmenitiesList;

	const [filterAmenities, setFilterAmenities] = React.useState({
		searchTerm: "",
		selectedCategory: ""
	});

	const [amenities, setAmenities] = React.useState(amenitiesList.amenities);

	const FilterAmenitiesBySearch = (searchTerm: string) => {
		setFilterAmenities({
			...filterAmenities,
			searchTerm: searchTerm
		});
		FilterAmenites(searchTerm, filterAmenities.selectedCategory);
	};

	const FilterAmenitiesByCategory = (selectedCategory: any) => {
		setFilterAmenities({
			...filterAmenities,
			selectedCategory: selectedCategory
		});
		FilterAmenites(filterAmenities.searchTerm, selectedCategory);
	};

	const ClearFilterAmenitiesByCategory = () => {
		const defaultCategory = "";
		setFilterAmenities({
			...filterAmenities,
			selectedCategory: defaultCategory
		});
		FilterAmenites(filterAmenities.searchTerm, defaultCategory);
	};

	const FilterAmenites = (amenitiesSearch: String, amenitiesByCategory: String) => {
		let filteredData = amenitiesList.amenities;
		if (amenitiesSearch.length > 2) {
			filteredData = filteredData.filter(obj =>
				JSON.stringify(obj.AmenitiesName).toLowerCase()
					.includes(amenitiesSearch.toLowerCase())
			);
		}
		if (amenitiesByCategory) {
			filteredData = filteredData.filter(obj =>
				obj.IdAmenitiesCategory === Number(amenitiesByCategory)
			);
		}
		setAmenities(filteredData);
	};

	return (
		<div data-id={id}>
			<div className="flex flex-row mt-5 mx-4 justify-between">
				<div className="w-2/12">
					<Input
						type="text"
						placeholder="Search Amenity"
						classNames={NextUIInputStyles}
						onValueChange={FilterAmenitiesBySearch}
						value={filterAmenities.searchTerm}
						isClearable={true}
						aria-label="Search Amenity"
					/>
				</div>

				<div className="w-2/12 mb-6">
					<Autocomplete 
						isRequired
						variant="bordered"
						placeholder="Select"
						aria-label="Select Amenity"
						radius="none"
						className="" 
						classNames={{
							listboxWrapper: "left-0 text-xs",
							selectorButton: "text-black",
							base: ""
						}}
						inputProps={{
							classNames: NextUIInputStyles
						}}
						onSelectionChange={FilterAmenitiesByCategory}
						onClear={ClearFilterAmenitiesByCategory}
						value={filterAmenities.selectedCategory}
					>
						{enterListingOptions?.AmenitiesCategories.map(data => (
							<AutocompleteItem key={data.IdAmenitiesCategory} value={data.AmenitiesCategoryName}>
								{data.AmenitiesCategoryName}
							</AutocompleteItem>
						))}
					</Autocomplete>
				</div>
			</div>
		
			<div className="mx-4 border flex flex-row flex-wrap min-h-[476px] max-h-[476px] overflow-auto">
				{amenities?.map(value => (
					<div
						className="w-2/12 p-2.5 border-r min-h-7"
						key={value.IdAmenities}
						data-category={value.IdAmenitiesCategory}
					>
						<Checkbox radius="full"
							classNames={{
								label: "text-xs left-0"
							}}
							isSelected={value.IsActive}
							key={value.IdAmenities}
							aria-label={value.AmenitiesName}
						>
							{value.AmenitiesName}
						</Checkbox>
					</div>
				))}
			</div>
		</div>
	);
};

export default AmenitiesTabContent;
