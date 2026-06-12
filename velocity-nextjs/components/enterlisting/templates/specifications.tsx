import React, {
	useRef 
} from "react";

import {
	Input,
	Autocomplete,
	AutocompleteItem,
	Textarea,
	DatePicker
} from "@nextui-org/react";
import { NextUIInputStyles } from "@/components/primitives";

import { useAppSelector } from "@/store/hooks";
import { EnterListingOptions } from "@/interfaces/components/IEnterListingOptions";

import { ICountry } from "@/interfaces/components/ICountry";

import StateSelector from "@/components/state-selector/render";
import { IState } from "@/interfaces/components/IStates";

import CitySelector from "@/components/city-selector/render";
import { ICity } from "@/interfaces/components/ICity";

import NeighborhoodSelector from "@/components/neighborhood-selector/render";
import { INeighborhood } from "@/interfaces/components/INeighborhood";

import AgentSelector from "@/components/agent-selector/render";
import { IAgent } from "@/interfaces/global/IGetAgentsBySearchTerm";

/* import {
	getLocalTimeZone, today
} from "@internationalized/date"; */

const SpecificationsTabContent = (
	props: {
		id: string;
	}
) => {

	const {
		id
	} = props;

	const getRoomsData = function (roomSize : number) {
		const
			rooms = [];
		for (let i : number = 0; i <= roomSize; i++) {
			rooms.push({
				key: i.toString(),
				Name: i.toString()
			});
		}
		return rooms;
	};

	const enterListingOptions = useAppSelector(state => state.enterlistingsOptions) as EnterListingOptions;

	const Bathrooms = getRoomsData(20);
	const Bedrooms = getRoomsData(30);

	const getDefaultCountry = (): ICountry => {
		let defaultCountry: ICountry = {
			Id: "",
			Name: ""
		};
		enterListingOptions?.Countries?.filter(value => value.Name === "United States").find((country) => {
			defaultCountry = {
				Id: country.Id.toString(),
				Name: country.Name
			};
		});
		return defaultCountry;
	};

	const [selectedCountry, setselectedCountry] = React.useState<ICountry>(getDefaultCountry);

	const stateSelectorRef = useRef<{ getCurrentState: () => IState | null }>(null);

	const citySelectorRef = useRef<{ getCurrentCity: () => ICity | null }>(null);

	const neighborhoodSelectorRef = useRef<{ getCurrentNeighborhood: () => INeighborhood | null }>(null);

	const agentSelectorRef= useRef<{ getCurrentAgent: () => IAgent | null }>(null);

	return (
		<div data-id={id} className="text-textGray">

			<div className="flex flex-row">

				<div className="w-6/12 mb-6 p-4 border-r">
					<div className="">
						<p className="mb-2.5 pb-2.5 border-b-1 uppercase font-bold text-xs">
					LISTING DETAILS
						</p>

						<div className="flex flex-row">

							<div className="w-4/12 mb-6">
								<Autocomplete
									isRequired
									label="Listing Type"
									variant="bordered"
									labelPlacement="outside"
									placeholder=" "
									radius="none"
									className=""
									classNames={{
										listboxWrapper: "left-0 text-xs",
										selectorButton: "text-black",
										base: ""
									}}
									defaultSelectedKey={enterListingOptions?.ListingTypes[0].IdListingType.toString()}
									inputProps={{
										classNames: NextUIInputStyles
									}}
									isClearable={false}
								>
									{enterListingOptions?.ListingTypes.map(data => (
										<AutocompleteItem key={data.IdListingType} value={data.Name}>
											{data.Name}
										</AutocompleteItem>
									))}
								</Autocomplete>
							</div>

							<div className="w-4/12 ml-6 mb-6">
								<Autocomplete
									isRequired
									label="Listing Status"
									variant="bordered"
									labelPlacement="outside"
									placeholder=" "
									radius="none"
									className=""
									classNames={{
										listboxWrapper: "left-0 text-xs",
										selectorButton: "text-black",
										base: ""
									}}
									defaultSelectedKey={enterListingOptions?.ListingStatuses[0].IdListingStatus.toString()}
									inputProps={{
										classNames: NextUIInputStyles
									}}
									isClearable={false}
								>
									{enterListingOptions?.ListingStatuses.map(data => (
										<AutocompleteItem key={data.IdListingStatus} value={data.Name}>
											{data.Name}
										</AutocompleteItem>
									))}
								</Autocomplete>
							</div>

							<div className="w-4/12 ml-6 mb-6">
								<Autocomplete
									isRequired
									label="Property Type"
									variant="bordered"
									labelPlacement="outside"
									placeholder=" "
									radius="none"
									className=""
									classNames={{
										listboxWrapper: "left-0 text-xs",
										selectorButton: "text-black",
										base: ""
									}}
									defaultSelectedKey={enterListingOptions?.ListingPropertyTypes[0].IdPropertyType.toString()}
									inputProps={{
										classNames: NextUIInputStyles
									}}
									isClearable={false}
								>
									{enterListingOptions?.ListingPropertyTypes.map(data => (
										<AutocompleteItem key={data.IdPropertyType} value={data.Name}>
											{data.Name}
										</AutocompleteItem>
									))}
								</Autocomplete>
							</div>
						</div>

						<div className="flex flex-row">

							<div className="w-4/12 mb-6">
								<Input
									key="outside"
									type="text"
									label="Listing / MLS ID"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>

							<div className="w-4/12 ml-6 mb-6">
								<Input
									key="outside"
									type="text"
									label="Year Built"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>

							<div className="w-4/12 ml-6 mb-6">
								<Input
									key="outside"
									type="text"
									label="Building / Community Name"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>
						</div>
					</div>

					<div className="">
						<p className="mb-2.5 pb-2.5 border-b-1 uppercase font-bold text-xs">
					LOCATION
						</p>

						<div className="flex flex-row">
							<div className="w-4/12 mb-6">
								<Input
									isRequired
									key="outside"
									type="text"
									label="Street Address"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>
							<div className="w-4/12 ml-6 mb-6">
								<Input
									key="outside"
									type="text"
									label="Unit"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>
							<div className="w-4/12 ml-6 mb-6">
								<Input
									key="outside"
									type="text"
									label="Display Address"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>
						</div>

						<div className="flex flex-row">

							<div className="w-4/12 mb-6">
								<Autocomplete
									isRequired
									label="Country"
									variant="bordered"
									labelPlacement="outside"
									placeholder=" "
									radius="none"
									className=""
									classNames={{
										listboxWrapper: "left-0 text-xs",
										selectorButton: "text-black",
										base: ""
									}}
									defaultSelectedKey={selectedCountry?.Id.toString()}
									inputProps={{
										classNames: NextUIInputStyles
									}}
									isClearable={false}
									onSelectionChange={(selection) => {
										let selectedCountry: ICountry;

										const filteredCountry = enterListingOptions?.Countries?.filter(value => value.Id.toString() === selection)[0];

										selectedCountry = {
											Id: filteredCountry?.Id.toString(),
											Name: filteredCountry?.Name
										};

										setselectedCountry(selectedCountry);
									}}
								>
									{enterListingOptions?.Countries.map(data => (
										<AutocompleteItem key={data.Id} value={data.Name}>
											{data.Name}
										</AutocompleteItem>
									))}
								</Autocomplete>
							</div>

							<div className="w-4/12 ml-6 mb-6">
								<StateSelector
									country={selectedCountry?.Name}
									onStateSelected={(state) => {
										console.log("This is the current state from the callback");
										console.log(state);
									}}
									ref={stateSelectorRef}
								/>
							</div>

							<div className="w-4/12 ml-6 mb-6">
								<CitySelector
									country={selectedCountry?.Name}
									stateSelectorRef={stateSelectorRef}
									onCitySelected={(city) => {
										console.log("This is the current city from the callback");
										console.log(city);
									}}
									ref={citySelectorRef}
								/>
							</div>
						</div>

						<div className="flex flex-row">
							<div className="w-4/12 mb-6">
								<Input
									isRequired
									key="outside"
									type="text"
									label="Zip / Postal Code "
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>
							<div className="w-4/12 ml-6 mb-6">
								<NeighborhoodSelector
									country={selectedCountry?.Name}
									stateSelectorRef={stateSelectorRef}
									citySelectorRef={citySelectorRef}
									onNeighborhoodSelected={(neighborhood) => {
										console.log("This is the current city from the callback");
										console.log(neighborhood);
									}}
									ref={neighborhoodSelectorRef}
								/>
							</div>
							<div className="w-4/12 ml-6 mb-6">
								<Input
									key="outside"
									type="text"
									label="Subdivision"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>
						</div>
					</div>

					<div className="">
						<p className="mb-2.5 pb-2.5 border-b-1 uppercase font-bold text-xs">
					FINANCIAL
						</p>

						<div className="flex flex-row">
							<div className="w-4/12 mb-6">
								<Input
									isRequired
									key="outside"
									type="text"
									label="Price"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>
							<div className="w-4/12 ml-6 mb-6">
								<Input
									key="outside"
									type="text"
									label="Annual Property Tax"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>
							<div className="w-4/12 ml-6 mb-6">
								<Input
									key="outside"
									type="text"
									label="Monthly Fees"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>
						</div>
					</div>

					<div className="">
						<p className="mb-2.5 pb-2.5 border-b-1 uppercase font-bold text-xs">
					SIZE
						</p>

						<div className="flex flex-row">

							<div className="w-4/12 mb-6">
								<Autocomplete
									isRequired
									label="Bedrooms"
									variant="bordered"
									labelPlacement="outside"
									placeholder=" "
									radius="none"
									className=""
									classNames={{
										listboxWrapper: "left-0 text-xs",
										selectorButton: "text-black",
										base: ""
									}}
									defaultSelectedKey={Bedrooms[0]?.key.toString()}
									inputProps={{
										classNames: NextUIInputStyles
									}}
									isClearable={false}
								>
									{Bedrooms.map(data => (
										<AutocompleteItem key={data.key} value={data.Name}>
											{data.Name}
										</AutocompleteItem>
									))}
								</Autocomplete>
							</div>

							<div className="w-4/12 ml-6 mb-6">
								<Autocomplete
									label="Full Bathrooms"
									variant="bordered"
									labelPlacement="outside"
									placeholder=" "
									radius="none"
									className=""
									classNames={{
										listboxWrapper: "left-0 text-xs",
										selectorButton: "text-black",
										base: ""
									}}
									defaultSelectedKey={Bathrooms[0]?.key.toString()}
									inputProps={{
										classNames: NextUIInputStyles
									}}
									isClearable={false}
								>
									{Bathrooms.map(data => (
										<AutocompleteItem key={data.key} value={data.Name}>
											{data.Name}
										</AutocompleteItem>
									))}
								</Autocomplete>
							</div>

							<div className="w-4/12 ml-6 mb-6">
								<Autocomplete
									label="Partial Bathrooms"
									variant="bordered"
									labelPlacement="outside"
									placeholder=" "
									radius="none"
									className=""
									classNames={{
										listboxWrapper: "left-0 text-xs",
										selectorButton: "text-black",
										base: ""
									}}
									defaultSelectedKey={Bathrooms.at(0)?.key}
									inputProps={{
										classNames: NextUIInputStyles
									}}
									isClearable={false}
								>
									{Bathrooms.map(data => (
										<AutocompleteItem key={data.key} value={data.Name}>
											{data.Name}
										</AutocompleteItem>
									))}
								</Autocomplete>
							</div>
						</div>

						<div className="flex flex-row">
							<div className="w-4/12 mb-6">
								<Input
									key="outside"
									type="text"
									label="Square Feet"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>
							<div className="w-4/12 ml-6 mb-6">
								<Input
									key="outside"
									type="text"
									label="Acres"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>
							<div className="w-4/12 ml-6 mb-6">
								<Input
									key="outside"
									type="text"
									label="Total Rooms"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>
						</div>
					</div>
				</div>

				<div className="w-6/12 mb-6 p-4">
					<div className="">
						<p className="mb-2.5 pb-2.5 border-b-1 uppercase font-bold text-xs">
							LISTING REPRESENTATIVES
						</p>

						<div className="flex flex-row">

							<div className="w-4/12 mb-6">
								<AgentSelector
									onAgentSelected={(agent) => {
										console.log("This is the current agent from the callback");
										console.log(agent);
									}}
									ref={agentSelectorRef}
								/>
							</div>

							<div className="w-4/12 ml-6 mb-6">
								<Input
									key="outside"
									type="text"
									label="Phone 1"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>

							<div className="w-4/12 ml-6 mb-6">
								<Autocomplete
									isRequired
									label="Phone 1 Type"
									variant="bordered"
									labelPlacement="outside"
									placeholder=" "
									radius="none"
									className=""
									classNames={{
										listboxWrapper: "left-0 text-xs",
										selectorButton: "text-black",
										base: ""
									}}
									defaultSelectedKey={enterListingOptions?.PhoneTypes[0].IdPhoneType.toString()}
									inputProps={{
										classNames: NextUIInputStyles
									}}
									isClearable={false}
								>
									{enterListingOptions?.PhoneTypes.map(data => (
										<AutocompleteItem key={data.IdPhoneType} value={data.Name}>
											{data.Name}
										</AutocompleteItem>
									))}
								</Autocomplete>
							</div>
						</div>

						<div className="flex flex-row">

							<div className="w-4/12 mb-6">
								<Input
									key="outside"
									type="email"
									label="Email"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>

							<div className="w-4/12 ml-6 mb-6">
								<Input
									key="outside"
									type="text"
									label="Phone 2"
									labelPlacement="outside"
									placeholder=" "
									classNames={NextUIInputStyles}
								/>
							</div>

							<div className="w-4/12 ml-6 mb-6">
								<Autocomplete
									isRequired
									label="Phone 2 Type"
									variant="bordered"
									labelPlacement="outside"
									placeholder=" "
									radius="none"
									className=""
									classNames={{
										listboxWrapper: "left-0 text-xs",
										selectorButton: "text-black",
										base: ""
									}}
									defaultSelectedKey={enterListingOptions?.PhoneTypes[0].IdPhoneType.toString()}
									inputProps={{
										classNames: NextUIInputStyles
									}}
									isClearable={false}
								>
									{enterListingOptions?.PhoneTypes.map(data => (
										<AutocompleteItem key={data.IdPhoneType} value={data.Name}>
											{data.Name}
										</AutocompleteItem>
									))}
								</Autocomplete>
							</div>
						</div>

						<div className="flex flex-row">

							<div className="w-full mb-6">

								<Textarea
									label="PROPERTY DESCRIPTION"
									labelPlacement="outside"
									variant="bordered"
									placeholder="Enter your description"
									disableAnimation
									disableAutosize
									radius="none"
									minRows={5}
									classNames={NextUIInputStyles}
								/>

							</div>
						</div>

					</div>

					<div className="">
						<p className="mb-2.5 pb-2.5 border-b-1 uppercase font-bold text-xs">
							OPEN HOUSES
						</p>

						<div className="grid grid-cols-3 gap-6 mb-6">

							<DatePicker
								key="outside"
								label="Open House 1"
								labelPlacement="outside"
								variant="bordered"
								radius="none"
								// minValue={today(getLocalTimeZone())}
								classNames={NextUIInputStyles}
								dateInputClassNames={NextUIInputStyles}
							/>

							<Autocomplete
								isRequired
								label="Time"
								variant="bordered"
								labelPlacement="outside"
								placeholder=" "
								radius="none"
								className=""
								classNames={{
									listboxWrapper: "left-0 text-xs",
									selectorButton: "text-black",
									base: ""
								}}
								defaultSelectedKey={enterListingOptions?.OpenhouseTimes[0].IdTime.toString()}
								inputProps={{
									classNames: NextUIInputStyles
								}}
								isClearable={false}
							>
								{enterListingOptions?.OpenhouseTimes.map(data => (
									<AutocompleteItem key={data.IdTime} value={data.Name}>
										{data.Name}
									</AutocompleteItem>
								))}
							</Autocomplete>

							<Input
								key="outside"
								type="text"
								label=" "
								labelPlacement="outside"
								placeholder=" "
								classNames={NextUIInputStyles}
							/>

							<Autocomplete
								isRequired
								label="Type"
								variant="bordered"
								labelPlacement="outside"
								placeholder=" "
								radius="none"
								className=""
								classNames={{
									listboxWrapper: "left-0 text-xs",
									selectorButton: "text-black",
									base: ""
								}}
								defaultSelectedKey={enterListingOptions?.OpenhouseTypes[0].IdOpenhouseType.toString()}
								inputProps={{
									classNames: NextUIInputStyles
								}}
								isClearable={false}
							>
								{enterListingOptions?.OpenhouseTypes.map(data => (
									<AutocompleteItem key={data.IdOpenhouseType} value={data.Name}>
										{data.Name}
									</AutocompleteItem>
								))}
							</Autocomplete>
						</div>
					</div>

					<div className="">
						<p className="mb-2.5 pb-2.5 border-b-1 uppercase font-bold text-xs">
							SCHOOLS
						</p>

						<div className="grid grid-cols-3 gap-6 mb-6">
							<Input
								key="outside"
								type="text"
								label="Elementary School"
								labelPlacement="outside"
								placeholder=" "
								classNames={NextUIInputStyles}
							/>

							<Input
								key="outside"
								type="text"
								label="Middle School"
								labelPlacement="outside"
								placeholder=" "
								classNames={NextUIInputStyles}
							/>

							<Input
								key="outside"
								type="text"
								label="High School"
								labelPlacement="outside"
								placeholder=" "
								classNames={NextUIInputStyles}
							/>

							<Input
								isRequired
								key="outside"
								type="text"
								label="School District"
								labelPlacement="outside"
								placeholder=" "
								classNames={NextUIInputStyles}
							/>

						</div>
					</div>
				</div>


			</div>
		</div>
	);
};

export default SpecificationsTabContent;
