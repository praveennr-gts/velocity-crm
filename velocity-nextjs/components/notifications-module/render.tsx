"use client";

import {
	useAppSelector, useAppStore
} from "@/store/hooks";
import { deleteNotification } from "@/store/slices/NotificationsModule";
import {
	CheckCircleIcon,
	ExclamationCircleIcon,
	ExclamationTriangleIcon,
	XMarkIcon
} from "@heroicons/react/20/solid";
import {
	motion, AnimatePresence
} from "framer-motion";
import React, { useEffect } from "react";

const NotificationsModule = ({ options }: { options?: { dismissSeconds?: number } }) => {
	const store = useAppStore();
	const notificationsState = useAppSelector(state => state.notificationsModule);

	useEffect(() => {
		const timers = notificationsState.map(notification =>
			setTimeout(
				() => store.dispatch(deleteNotification(notification.id)),
				options?.dismissSeconds ? options.dismissSeconds * 1000 : 5000
			)
		);

		return () => timers.forEach(clearTimeout); // Clear timers on unmount
	}, [notificationsState, options?.dismissSeconds, store]);

	const notificationVariants = {
		initial: {
			x: "100%", opacity: 0
		},
		animate: {
			x: 0, opacity: 1
		},
		exit: {
			x: "100%", opacity: 0
		}
	};

	return (
		<div className="notifications-module-wrapper fixed top-5 right-5 z-[600] flex flex-col gap-4">
			<AnimatePresence>
				{notificationsState.map(item => (
					<motion.div
						key={item.id} // Use unique `id` as key
						className={`notifications-module cursor-pointer p-3 rounded-lg ${item.type === "success"
							? "bg-green-800/80"
							: item.type === "warning"
								? "bg-orange-600/75"
								: item.type === "danger"
									? "bg-red-600/75"
									: "bg-gray-950/70"
						}`}
						variants={notificationVariants}
						initial="initial"
						animate="animate"
						exit="exit"
						transition={{
							type: "spring", stiffness: 300, damping: 30
						}}
					>
						<div className="flex flex-row items-center gap-2">
							{item.type !== "info" && (
								<div
									className={`icon-holder rounded-full w-7 h-7 bg-black/90 flex items-center justify-center ${item.type === "success"
										? "text-green-400"
										: item.type === "warning"
											? "text-orange-600"
											: item.type === "danger"
												? "text-red-600"
												: "text-white"
									}`}
								>
									{item.type === "success" && <CheckCircleIcon className="w-5 h-5" />}
									{item.type === "warning" && <ExclamationTriangleIcon className="w-5 h-5" />}
									{item.type === "danger" && <ExclamationCircleIcon className="w-5 h-5" />}
								</div>
							)}

							<div className="flex flex-col gap-2 flex-1">
								<div className="title text-white font-bold text-base">{item.title}</div>
								<div className="message text-white font-medium text-xs">{item.message}</div>
							</div>
							<div
								className="delete-icon-holder rounded-full w-4 h-4 bg-black/90 flex items-center justify-center hover:bg-WhiteSmoke transition-all transition-150"
								onClick={() => store.dispatch(deleteNotification(item.id))}
							>
								<XMarkIcon className="text-white w-3 h-3 group-hover:text-black" />
							</div>
						</div>
					</motion.div>
				))}
			</AnimatePresence>
		</div>
	);
};

export default NotificationsModule;
