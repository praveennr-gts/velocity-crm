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
import { IState } from "@/interfaces/components/IStates";

const StateSelector = forwardRef((
	props: {
		country: string;
		onStateSelected?: (_state: IState | null) => void; // Callback to parent component
	},
	ref: React.Ref<{ getCurrentState: () => IState | null }>
) => {

	const {
		country,
		onStateSelected
	} = props;

	const userSelector = useAppSelector(state => state.user) as IUserContext;

	const [selectedState, setSelectedState] = useState<IState | null>(null);
	const [states, setStates] = useState<IState[]>([]);
	const [loading, setLoading] = useState(false);

	// Fetch states with debounce
	// eslint-disable-next-line react-hooks/exhaustive-deps
	const fetchStates = useCallback(
		debounce(async (searchTerm: string) => {

			setLoading(true);

			try {
				const response = await fetch(
					"/api/helpers/getStates",
					{
						method: "POST",
						headers: {
							"Content-Type": "application/json"
						},
						body: JSON.stringify({
							country,
							searchTerm,
							idAccountGroup: userSelector?.contextData?.CurrentContext?.IdAccountGroup
						})
					});

				if (response.ok) {
					const data = await response.json();
					console.log(data.states);
					setStates(data.states || []); // Assuming API returns `states` array
				}
				else {
					console.error("Failed to fetch states");
				}
			}
			catch (error) {
				console.error("Error fetching states:", error);
			}
			finally {
				setLoading(false);
			}
		}, 300), // Adjust debounce time as needed
		[country, userSelector]
	);

	const handleInputChange = (value: string) => {
		if (value.trim()) {
			fetchStates(value);
		}
		else {
			setStates([]);
		}
	};

	// Expose methods via the ref to the parent component
	useImperativeHandle(ref, () => {
		return {
			getCurrentState: () => selectedState // Expose current selected state
		};
	});

	return (
		<Autocomplete
			isRequired
			label="State/Province"
			variant="bordered"
			labelPlacement="outside"
			placeholder="Enter Location"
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
				const selectedState = states.find(state => state.id === selection?.toString());

				// store component internal state
				setSelectedState(selectedState || null);

				if (onStateSelected) {
					// use the callback to notify the parent component if this one is provided
					onStateSelected(selectedState || null);
				}
			}}
			onInputChange={value => handleInputChange(value)}
		>
			{states.map(state => (
				<AutocompleteItem key={state.id} value={state.name}>
					{state.name}
				</AutocompleteItem>
			))}
		</Autocomplete>
	);
});

// you need to define a displayName for the component if you are using forwardRef
StateSelector.displayName = "StateSelector";

export default StateSelector;

