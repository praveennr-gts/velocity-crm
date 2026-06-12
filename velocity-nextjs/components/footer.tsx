"use client";

import { Link } from "@nextui-org/link";
import { Image } from "@nextui-org/image";

import { useSession } from "next-auth/react";
import { useAppSelector } from "@/store/hooks";
import { isUserAuthorized } from "@/misc/helpers/Helper.UserAccess";
import { Data as IContextData } from "@/interfaces/global/IUserContext";
// import { Button } from "@nextui-org/react";
// import { useAppStore } from "@/store/hooks";
// import {
// 	clearNotifications, pushNotification
// } from "@/store/slices/NotificationsModule";

export const Footer = () => {

	const userSession = useSession();
	// const store = useAppStore();
	const
		userContextState = useAppSelector(state => state.userContext) as IContextData,
		isUserHasAccess = function (permissionKey: string): boolean {
			return permissionKey === "" ? true : isUserAuthorized(userContextState, permissionKey);
		};

	return (
		userSession?.status === "authenticated" && !isUserHasAccess("website-design-studio") ? <>
			{/* <div className="flex flex-row items-center justify-between p-5 bg-black">
				<Button color="success"
					onClick={() => {
						store.dispatch(pushNotification({
							title: "Hi Suriya !",
							message: "This is a success notification",
							type: "success"
						}));
					}}
				>
					Show Notification success
				</Button>
				<Button color="warning"
					onClick={() => {
						store.dispatch(pushNotification({
							title: "Hi Suriya !",
							message: "This is a warning notification",
							type: "warning"
						}));
					}}
				>
					Show Notification warning
				</Button>
				<Button color="danger"
					onClick={() => {
						store.dispatch(pushNotification({
							title: "Hi Suriya !",
							message: "This is a danger notification",
							type: "danger"
						}));
					}}
				>
					Show Notification danger
				</Button>
				<Button color="default"
					onClick={() => {
						store.dispatch(pushNotification({
							title: "Hi Suriya !",
							message: "This is a info notification",
							type: "info"
						}));
					}}
				>
					Show Notification info
				</Button>
				<Button color="primary"
					onClick={() => {
						store.dispatch(clearNotifications());
					}}
				>
					Clear All Notifications
				</Button>
			</div> */}
			<footer className="w-full flex flex-col md:flex-row items-center justify-between py-3 p-5 bg-black">

				<Link
					isExternal
					className="flex items-center gap-1 text-current mb-3 md:mb-0"
					href="https://www.gabrielstechnology.com/"
					title="Gabriels Technology Solutions"
				>
					<Image
						alt="gts"
						height={31}
						radius="none"
						src="https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/common/gts-logo.png"
						width={31}
					/>
					<p className="text-light-blue text-xs">
						{" "}Gabriels Technology Solutions{" "}
					</p>
				</Link>

				<Link
					isExternal
					className="flex items-end gap-1 text-current mb-3 md:mb-0"
					href="help"
					title="terms"
				>
					<p className="text-light-blue text-xs">
						{" "}Terms and Conditions{" "}
					</p>
				</Link>
			</footer>
		</> : null
	);
};
