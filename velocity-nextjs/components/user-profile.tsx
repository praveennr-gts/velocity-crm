"use client";

import { Data as IUserData } from "@/interfaces/global/IUserDetail";
import { UserSignOut } from "@/services/UserAuth";
import { useAppSelector } from "@/store/hooks";
import {
	PowerIcon, UserCircleIcon
} from "@heroicons/react/20/solid";
import {
	Dropdown, DropdownTrigger, Avatar, DropdownMenu, DropdownItem
} from "@nextui-org/react";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";

export const UserProfile = () => {

	const router = useRouter();

	const userDetailState = useAppSelector(state => state.userDetail) as IUserData;
	const noProfileImage = "https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/templatestudio/user.png";

	const handleLogout = async () => {
		// remove session from BE server also
		const _response = await UserSignOut();

		const responseLogout = await signOut({
			redirect: false,
			callbackUrl: "/api/auth/signout"
		});

		if (responseLogout) {
			router.push("/Login");
		}
	};

	return (
		<div className="flex items-center gap-4">
			<Dropdown placement="bottom-end">
				<DropdownTrigger>
					<Avatar
						as="button"
						className="transition-transform"
						src={userDetailState?.user?.ProfileRoundelImageUrl || noProfileImage }
					/>
				</DropdownTrigger>
				<DropdownMenu aria-label="Profile Actions" variant="flat">
					<DropdownItem key="signedin" className="h-14 gap-2">
						<p className="font-semibold">Signed in as</p>
						<p className="font-semibold">
							{userDetailState?.user?.Email}
						</p>
					</DropdownItem>
					<DropdownItem key="profile">
						<div className="flex flex-row gap-2 items-center">
							<UserCircleIcon className="w-4 h-4 text-black/70" />
							<span>My Profile</span>
						</div>
					</DropdownItem>
					<DropdownItem
						key="logout"
						color="danger"
						onClick={(e) => {
							e.preventDefault();
							handleLogout();
						}}
						onPress={() => {
							handleLogout();
						}}
					>
						<div className="flex flex-row gap-2 items-center">
							<PowerIcon className="w-4 h-4 text-black/70" />
							<span>Log Out</span>
						</div>
					</DropdownItem>
				</DropdownMenu>
			</Dropdown>
		</div>
	);
};
