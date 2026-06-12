import { INotificationsNodule } from "@/interfaces/components/INotificationsModule";
import { nanoid } from "nanoid";
import {
	createSlice, PayloadAction
} from "@reduxjs/toolkit";

const initialState: INotificationsNodule[] = [];

const NotificationsModuleSlice = createSlice({
	name: "notificationsModule",
	initialState,
	reducers: {
		pushNotification: (state, action: PayloadAction<INotificationsNodule>) => {
			state.push({
				...action.payload,
				id: action?.payload?.id ? action?.payload?.id : nanoid()
			}); // Direct mutation
		},
		deleteNotification: (state, action: PayloadAction<string | undefined>) => state.filter(notification => notification.id !== action.payload),
		clearNotifications: () => initialState
	}
});

export const {
	pushNotification,
	deleteNotification,
	clearNotifications
} = NotificationsModuleSlice.actions;
export default NotificationsModuleSlice.reducer;
