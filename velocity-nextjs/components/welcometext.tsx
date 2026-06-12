"use client";

import { Data as IUserData } from "@/interfaces/global/IUserDetail";
import {
	useAppSelector
} from "@/store/hooks";

const WelcomeText = () => {

	const userDetails = useAppSelector(state => state.userDetail) as IUserData;

	if (Object.keys(userDetails).length > 0) {
		return (
			<>
				<h5 className="font-semibold text-center text-3xl mb-5">
					Welcome back {userDetails?.user?.FirstName} {userDetails?.user?.LastName} !
				</h5>
			</>
		);
	}
	else {
		return null;
	}

};

export default WelcomeText;
