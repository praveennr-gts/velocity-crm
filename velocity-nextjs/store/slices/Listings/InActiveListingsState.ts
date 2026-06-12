import {
	IListingsData 
} from "@/interfaces/components/IEnterListingsByStatus";

import {
	createSlice, PayloadAction 
} from "@reduxjs/toolkit";

const initialListingCount: number = 0;

const initialState: IListingsData | {} = {
	listings: [],
	totalListingCount: initialListingCount
};

const InActiveListingsSlice = createSlice({
	name: "inactivelistings",
	initialState,
	reducers: {
		setInActiveListings: (state, action: PayloadAction<IListingsData[]>) => {
			return {
				...state,
				listings: action.payload
			};
		},
		setInActiveListingsCount: (state, action: PayloadAction<Number>) => {
			return {
				...state,
				totalListingCount: action.payload
			};
		},
		clearInActiveListings: () => initialState
	}
});

export const {
	setInActiveListings, setInActiveListingsCount, clearInActiveListings
} = InActiveListingsSlice.actions;

export default InActiveListingsSlice.reducer;
