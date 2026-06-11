import { IUser } from "@/interfaces/global/IUser";
import {
	createSlice, PayloadAction
} from "@reduxjs/toolkit";

const initialState: IUser | {} = {
	count: 0
};

const userSlice = createSlice({
	name: "user",
	initialState,
	reducers: {
		setUser: (state, action: PayloadAction<IUser>) => {
			return {
				...state,
				...action.payload
			};
		},
		setCount: (state, action: PayloadAction<number>) => {
			return {
				...state,
				count: action.payload
			};
		},
		clearUser: () => initialState
	}
});

export const {
	setUser, clearUser, setCount
} = userSlice.actions;
export default userSlice.reducer;
