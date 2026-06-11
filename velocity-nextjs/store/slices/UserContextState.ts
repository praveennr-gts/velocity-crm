import { Data as IContextData } from "@/interfaces/global/IUserContext";
import {
	createSlice, PayloadAction
} from "@reduxjs/toolkit";

const initialState: IContextData | {} = {};

const userContextSlice = createSlice({
	name: "userContext",
	initialState,
	reducers: {
		setUserContext: (state, action: PayloadAction<IContextData>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearUserContext: () => initialState
	}
});

export const {
	setUserContext, clearUserContext
} = userContextSlice.actions;
export default userContextSlice.reducer;
