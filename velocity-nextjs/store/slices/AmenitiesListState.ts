import { AmenitiesList } from "@/interfaces/components/IGetAmenities";

import {
	createSlice, PayloadAction 
} from "@reduxjs/toolkit";

const initialState: AmenitiesList | {} = {};

const AmenitiesSlice = createSlice({
	name: "enterListing",
	initialState,
	reducers: {
		setAmenitiesList: (state, action: PayloadAction<AmenitiesList>) => {
			return {
				...state,
				amenities: action.payload
			};
		},
		clearAmenitiesList: () => initialState
	}
});

export const {
	setAmenitiesList, clearAmenitiesList
} = AmenitiesSlice.actions;
export default AmenitiesSlice.reducer;
