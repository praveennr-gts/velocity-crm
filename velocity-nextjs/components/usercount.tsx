"use client";

import { IUser } from "@/interfaces/global/IUser";
import {
	useAppStore, useAppSelector
} from "@/store/hooks";
import { setCount } from "@/store/slices/UserState";

const UserCount = () => {

	const store = useAppStore();
	const userState = useAppSelector(state => state.user) as IUser;

	console.log(userState.count);

	return (
		<div>
			<button
				onClick={() => {
					store.dispatch(setCount(userState.count + 1));
				}}
			>
				Increase
			</button>
		</div>
	);
};

export default UserCount;
