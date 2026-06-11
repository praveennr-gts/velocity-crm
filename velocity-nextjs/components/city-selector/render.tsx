import {
	Autocomplete, AutocompleteItem
} from "@nextui-org/react";
import React, {
	useCallback,
	useState,
	useImperativeHandle,
	forwardRef
} from "react";
import { NextUIInputStyles } from "../primitives";
import { useAppSelector } from "@/store/hooks";
import { Data as IUserContext } from "@/interfaces/global/IUserContext";
import { debounce } from "lodash";
import { ICity } from "@/interfaces/components/ICity";


const CitySelector = forwardRef((
	props: {
		country: string;
		stateSelectorRef: any,
		onCitySelected?: (_state: ICity | null) => void; // Callback to parent component
	},
	ref: React.Ref<{ getCurrentCity: () => ICity | null }>
) => {

	const {
		country,
		stateSelectorRef,
		onCitySelected
	} = props;

	const userSelector = useAppSelector(state => state.user) as IUserContext;

	const [selectedCity, setSelectedCity] = useState<ICity | null>(null);
	const [cities, setCities] = useState<ICity[]>([]);
	const [loading, setLoading] = useState(false);

	// Fetch states with debounce
	// eslint-disable-next-line react-hooks/exhaustive-deps
	const fetchCities = useCallback(
		debounce(async (searchTerm: string) => {

			if (searchTerm?.length < 3) {
				return;
			}

			let state = "";

			if (stateSelectorRef?.current) {
				const currentSelectedState = stateSelectorRef?.current.getCurrentState();

				console.log(currentSelectedState);

				state = currentSelectedState?.name;
			}

			if (state ) {

				setLoading(true);

				try {
					const response = await fetch(
						"/api/helpers/getCities",
						{
							method: "POST",
							headers: {
								"Content-Type": "application/json"
							},
							body: JSON.stringify({
								country,
								state,
								searchTerm,
								idAccountGroup: userSelector?.contextData?.CurrentContext?.IdAccountGroup
							})
						});

					if (response.ok) {
						const data = await response.json();
						console.log(data.cities);
						setCities(data.cities || []); // Assuming API returns `cities` array
					}
					else {
						console.error("Failed to fetch cities");
					}
				}
				catch (error) {
					console.error("Error fetching cities:", error);
				}
				finally {
					setLoading(false);
				}
			}
			else {
				alert("State is required");
			}
		}, 300), // Adjust debounce time as needed
		[country, userSelector]
	);

	const handleInputChange = (value: string) => {
		if (value.trim()) {
			fetchCities(value);
		}
		else {
			setCities([]);
		}
	};

	// Expose methods via the ref to the parent component
	useImperativeHandle(ref, () => {
		return {
			getCurrentCity: () => selectedCity // Expose current selected state
		};
	});

	return (
		<Autocomplete
			isRequired
			label="City"
			variant="bordered"
			labelPlacement="outside"
			placeholder="Enter City"
			radius="none"
			isLoading={loading}
			classNames={{
				listboxWrapper: "left-0 text-xs",
				selectorButton: "hidden",
				base: ""
			}}
			inputProps={{
				classNames: NextUIInputStyles
			}}
			onSelectionChange={(selection) => {
				// find the state object from the array
				const selectedCity = cities.find(state => state.id === selection?.toString());

				// store component internal state
				setSelectedCity(selectedCity || null);

				if (onCitySelected) {
					// use the callback to notify the parent component if this one is provided
					onCitySelected(selectedCity || null);
				}
			}}
			onInputChange={value => handleInputChange(value)}
		>
			{cities.map(city => (
				<AutocompleteItem key={city.id} value={city.name}>
					{city.name}
				</AutocompleteItem>
			))}
		</Autocomplete>
	);
});

// you need to define a displayName for the component if you are using forwardRef
CitySelector.displayName = "CitySelector";

export default CitySelector;

