"use client";

import { 
	useState, useRef
} from "react";
import { useAppStore } from "@/store/hooks";
import {
	Popover, PopoverTrigger, PopoverContent
} from "@nextui-org/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faEdit,  faGlobe, faEye, faGear
} from "@fortawesome/free-solid-svg-icons";
import EditAgentWebsiteModal, { EditAgentWebsiteModalRefHandle } from "../modals/editAgentWebsite";
import StripeSubscriptionRender, { usePurchasePlanModal } from "@/components/stripe-subscription/render";
import { pushNotification } from "@/store/slices/NotificationsModule";

const WebsiteActionsPopover = (
	props: {
		data: any,
		onPageReload: () => void;
	}
) => {

	const {
		data,
		onPageReload
	} = props;

	const store = useAppStore();
	const [isOpen, setIsOpen] = useState(false);
	const itemStyles = "flex items-center border-b h-9 bg-white hover:bg-[#f6f8fB] p-2 pl-3 cursor-pointer";

	const editAgentWebsiteRef = useRef<EditAgentWebsiteModalRefHandle>(null);
	const {
		purchasePlanModalRef, 
		openPurchasePlanModal
	} = usePurchasePlanModal();

	const getFormattedDate = (expiryDate: string) => {
		const subscriptionEndDate: Date = new Date(expiryDate),
			formattedDate = `${String(subscriptionEndDate.getMonth() + 1).padStart(2, "0")}-${String(subscriptionEndDate.getDate()).padStart(2, "0")}-${subscriptionEndDate.getFullYear()}`;

		return formattedDate;
	};

	const getAgentWebsitePlan = async (data: any) => {
		const requestPayload = {
			idAgent: data.IdAgent
		};

		try {
			const responseBE = await fetch(
				"/api/agentmanager/getAgentWebsitePlan", {
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (responseBE.ok) {
				const getResponse = await responseBE.json(),
					getPlanData = getResponse?.data?.Data;

				const defaultParams = {
					idAgent: data.IdAgent,
					agentName: data.AgentName,
					planType: getPlanData?.SubscriptionPlanType === 1 ? "MonthlyBrokerAgentWebsite" : "AnnualBrokerAgentWebsite",
					isSSL: getPlanData?.AddSSLCertificate,
					expirationDate: getFormattedDate(getPlanData?.SubscriptionExpirationDate),
					productName: "Broker Agent Website",
					productType: 4
				};

				openPurchasePlanModal(defaultParams, true);
			}
			else {
				store.dispatch(pushNotification({
					title: "Error",
					message: "Please retry.",
					type: "danger"
				}));
			}
		}
		catch (error) {
			console.log("Error getting agent website plan: ", error);
		}
	};

	const handlePostPayment = (data: any) => {
		store.dispatch(pushNotification({
			title: "Success",
			message: data,
			type: "success"
		}));
		onPageReload();
	};

	return (
		<>
			<div
				onMouseEnter={() => setIsOpen(true)}
				onMouseLeave={() => setIsOpen(false)}
				style={{ display: "inline-block" }}
			>
				<Popover
					isOpen={isOpen}
					placement="bottom-start"
					showArrow={false}
					classNames={{
						content: "rounded-none border border-solid border-[#ccc] border-b-0 p-0"
					}}
				>
					<PopoverTrigger>
						<span style={{ cursor: "pointer" }}>
							<FontAwesomeIcon
								icon={faGlobe}
								fontSize={18}
								style={{ color: "#fec90d" }}
							/>
						</span>
					</PopoverTrigger>

					<PopoverContent>
						<div className="w-24">
							<a
								href={data.AgentWebsiteUrl}
								target="_blank"
							>
								<div className={itemStyles}>
									<FontAwesomeIcon
										icon={faEye}
										fontSize={12}
										style={{ color: "#91a1c1" }}
									/>
									<span className="text-[#6E7073] text-xs ml-1">View</span>
								</div>
							</a>							
							<div className={itemStyles}
								onClick={() => {
									editAgentWebsiteRef.current?.open(data);
									setIsOpen(false);
								}}
							>
								<FontAwesomeIcon
									icon={faEdit}
									fontSize={12}
									style={{ color: "#91a1c1" }}
								/>
								<span className="text-[#6E7073] text-xs ml-1">Edit</span>
							</div>
							<div className={itemStyles}
								onClick={() => {
									getAgentWebsitePlan(data);
									setIsOpen(false);
								}}
							>
								<FontAwesomeIcon
									icon={faGear}
									fontSize={12}
									style={{ color: "#91a1c1" }}
								/>
								<span className="text-[#6E7073] text-xs ml-1">Plan</span>
							</div>
						</div>
					</PopoverContent>
				</Popover>
			</div>

			<EditAgentWebsiteModal
				ref={editAgentWebsiteRef}
				type="onlyedit"
			/>

			<StripeSubscriptionRender
				purchasePlanModalRef={purchasePlanModalRef}
				onPostPayment={handlePostPayment}
				onInValidSubscription={onPageReload}
			/>
		</>
	);
};

export default WebsiteActionsPopover;
