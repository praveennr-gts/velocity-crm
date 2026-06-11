import {
	IMyListingsData
} from "@/interfaces/components/IMyListings";

import {
	createSlice, PayloadAction 
} from "@reduxjs/toolkit";

const initialListingCount: number = 0;

const initialState: IMyListingsData | {} = {
	listings: [],
	totalListingCount: initialListingCount
};

const ActiveListingsSlice = createSlice({
	name: "activelistings",
	initialState,
	reducers: {
		setActiveListings: (state, action: PayloadAction<IMyListingsData[]>) => {
			return {
				...state,
				listings: action.payload
			};
		},
		setActiveListingsCount: (state, action: PayloadAction<Number>) => {
			return {
				...state,
				totalListingCount: action.payload
			};
		},
		clearActiveListings: () => initialState
	}
});

export const {
	setActiveListings, setActiveListingsCount, clearActiveListings
} = ActiveListingsSlice.actions;

export default ActiveListingsSlice.reducer;
