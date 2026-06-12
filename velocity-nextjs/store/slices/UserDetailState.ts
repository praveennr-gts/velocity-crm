import { Data as IUserData } from "@/interfaces/global/IUserDetail";
import {
	createSlice, PayloadAction
} from "@reduxjs/toolkit";

const initialState: IUserData | {} = {};

const userDetailSlice = createSlice({
	name: "userDetail",
	initialState,
	reducers: {
		setUserDetail: (state, action: PayloadAction<IUserData>) => {
			return {
				...state,
				...action.payload
			};
		},
		clearUserDetail: () => initialState
	}
});

export const {
	setUserDetail, clearUserDetail
} = userDetailSlice.actions;
export default userDetailSlice.reducer;
