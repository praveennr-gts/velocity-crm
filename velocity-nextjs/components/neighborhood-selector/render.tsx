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
// import { ICity } from "@/interfaces/components/ICity";
import { INeighborhood } from "@/interfaces/components/INeighborhood";


const NeighborhoodSelector = forwardRef((
	props: {
		country: string;
		stateSelectorRef: any,
		citySelectorRef: any,
		onNeighborhoodSelected?: (_state: INeighborhood | null) => void; // Callback to parent component
	},
	ref: React.Ref<{ getCurrentNeighborhood: () => INeighborhood | null }>
) => {

	const {
		country,
		stateSelectorRef,
		citySelectorRef,
		onNeighborhoodSelected
	} = props;

	const userSelector = useAppSelector(state => state.user) as IUserContext;

	const [selectedNeighborhood, setSelectedNeighborhood] = useState<INeighborhood | null>(null);
	const [neighborhoods, setNeighborhoods] = useState<INeighborhood[]>([]);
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

			let city = "";

			if (citySelectorRef?.current) {
				const currentSelectedCity = citySelectorRef?.current.getCurrentCity();

				console.log(currentSelectedCity);

				city = currentSelectedCity?.name;
			}

			if (state && city) {

				setLoading(true);

				try {
					const response = await fetch(
						"/api/helpers/getNeighborhood",
						{
							method: "POST",
							headers: {
								"Content-Type": "application/json"
							},
							body: JSON.stringify({
								country,
								state,
								city,
								searchTerm,
								idAccountGroup: userSelector?.contextData?.CurrentContext?.IdAccountGroup
							})
						});

					if (response.ok) {
						const data = await response.json();
						console.log(data.neighborhoods);
						setNeighborhoods(data.neighborhoods || []); // Assuming API returns `cities` array
					}
					else {
						console.error("Failed to fetch neighborhoods");
					}
				}
				catch (error) {
					console.error("Error fetching neighborhoods:", error);
				}
				finally {
					setLoading(false);
				}
			}
			else {
				// TODO have a proper error message
				if (!state) {
					alert("State is required");
				}

				if (!city) {
					alert("City is required");
				}
			}
		}, 300), // Adjust debounce time as needed
		[country, userSelector]
	);

	const handleInputChange = (value: string) => {
		if (value.trim()) {
			fetchCities(value);
		}
		else {
			setNeighborhoods([]);
		}
	};

	// Expose methods via the ref to the parent component
	useImperativeHandle(ref, () => {
		return {
			getCurrentNeighborhood: () => selectedNeighborhood // Expose current selected state
		};
	});

	return (
		<Autocomplete
			isRequired
			label="Neighborhood"
			variant="bordered"
			labelPlacement="outside"
			placeholder="Enter Neighborhood"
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
				const selectedNeighborhood = neighborhoods.find(neighborhood => neighborhood.id === selection?.toString());

				// store component internal state
				setSelectedNeighborhood(selectedNeighborhood || null);

				if (onNeighborhoodSelected) {
					// use the callback to notify the parent component if this one is provided
					onNeighborhoodSelected(selectedNeighborhood || null);
				}
			}}
			onInputChange={value => handleInputChange(value)}
		>
			{neighborhoods.map(neighborhood => (
				<AutocompleteItem key={neighborhood.id} value={neighborhood.name}>
					{neighborhood.name}
				</AutocompleteItem>
			))}
		</Autocomplete>
	);
});

// you need to define a displayName for the component if you are using forwardRef
NeighborhoodSelector.displayName = "NeighborhoodSelector";

export default NeighborhoodSelector;

