import { EnterListingOptions } from "@/interfaces/components/IEnterListingOptions";

import {
	createSlice, PayloadAction 
} from "@reduxjs/toolkit";

const initialState: EnterListingOptions | {} = {};

const enterListingOptionsSlice = createSlice({
	name: "enterListing",
	initialState,
	reducers: {
		setEnterListingOptions: (state, action: PayloadAction<EnterListingOptions>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearEnterListingOptions: () => initialState
	}
});

export const {
	setEnterListingOptions, clearEnterListingOptions
} = enterListingOptionsSlice.actions;
export default enterListingOptionsSlice.reducer;
