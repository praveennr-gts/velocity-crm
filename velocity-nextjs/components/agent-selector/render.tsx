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
import { IUser } from "@/interfaces/global/IUser";
import { debounce } from "lodash";
import { IAgent } from "@/interfaces/global/IGetAgentsBySearchTerm";


const AgentSelector = forwardRef((
	props: {
		onAgentSelected?: (_state: IAgent | null) => void; // Callback to parent component
	},
	ref: React.Ref<{ getCurrentAgent: () => IAgent | null }>
) => {

	const {
		onAgentSelected
	} = props;

	const userSelector = useAppSelector(state => state.user) as IUser;

	const [selectedAgent, setSelectedAgent] = useState<IAgent | null>(null);
	const [agents, setAgents] = useState<IAgent[]>([]);
	const [loading, setLoading] = useState(false);

	// Fetch states with debounce
	// eslint-disable-next-line react-hooks/exhaustive-deps
	const fetchAgents = useCallback(
		debounce(async (searchTerm: string) => {

			if (searchTerm?.length < 3) {
				return;
			}

			setLoading(true);

			try {
				const response = await fetch(
					"/api/helpers/getAgentsBySearchTerm",
					{
						method: "POST",
						headers: {
							"Content-Type": "application/json"
						},
						body: JSON.stringify({
							searchTerm
						})
					});

				if (response.ok) {
					const data = await response.json();
					console.log(data.agents);
					setAgents(data.agents || []); // Assuming API returns `agents` array
				}
				else {
					console.error("Failed to fetch agents");
				}
			}
			catch (error) {
				console.error("Error fetching agents:", error);
			}
			finally {
				setLoading(false);
			}
		}, 300), // Adjust debounce time as needed
		[userSelector]
	);

	const handleInputChange = (value: string) => {
		if (value.trim()) {
			fetchAgents(value);
		}
		else {
			setAgents([]);
		}
	};

	// Expose methods via the ref to the parent component
	useImperativeHandle(ref, () => {
		return {
			getCurrentAgent: () => selectedAgent // Expose current selected state
		};
	});

	return (
		<Autocomplete
			isRequired
			label="Agent"
			variant="bordered"
			labelPlacement="outside"
			placeholder="Enter Name"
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
				const selectedCity = agents.find(agent => agent.Key === selection?.toString());

				// store component internal state
				setSelectedAgent(selectedCity || null);

				if (onAgentSelected) {
					// use the callback to notify the parent component if this one is provided
					onAgentSelected(selectedCity || null);
				}
			}}
			onInputChange={value => handleInputChange(value)}
		>
			{agents.map(agent => (
				<AutocompleteItem key={agent.Key} value={agent.Value}>
					{agent.Value}
				</AutocompleteItem>
			))}
		</Autocomplete>
	);
});

// you need to define a displayName for the component if you are using forwardRef
AgentSelector.displayName = "AgentSelector";

export default AgentSelector;

