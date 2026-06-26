"use client";

import React, {
	useState, forwardRef, useImperativeHandle
} from "react";
import { ModalContent } from "@nextui-org/react";
import { useAppStore } from "@/store/hooks";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPowerOff } from "@fortawesome/free-solid-svg-icons";
import { pushNotification } from "@/store/slices/NotificationsModule";
import {
	AppModal, ModalHeaderBar, ConfirmBody, ConfirmFooter
} from "@/components/ui/modal";

export type InactivateModalRefHandle = {
	open: (_data: any) => void;
	close: () => void;
};

type ModalProps = {
	onDeactivateSuccess: (_data: any) => void;
};

const InactivateModal = forwardRef < InactivateModalRefHandle, ModalProps > (({ onDeactivateSuccess }, ref) => {

	const store = useAppStore();
	const [isInactivateModalOpen, setInactivateModalOpen] = useState(false);
	const [isInActLoading, setIsInActLoading] = useState(false);
	const [agentData, setAgentData] = useState<any>({});

	useImperativeHandle(ref, () => {
		return {
			open: (data: any) => {
				setAgentData(data);
				setInactivateModalOpen(true);
			},
			close: () => setInactivateModalOpen(false)
		};
	});


	const handleDeactivateSubscription = async () => {
		setIsInActLoading(true);
		const requestPayload = {
			idAgent: agentData.idAgent
		};

		try {
			const responseBE = await fetch(
				"/api/stripepayments/deactivateAgentWebsiteSubscription", {
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (responseBE.ok) {
				const getDeactivateResponse = await responseBE.json(),
					getDeactivateData = getDeactivateResponse?.data;

				if (getDeactivateData.Status) {
					onDeactivateSuccess("Website Inactivated Successfully.");
					handleModalClose();
				}
				else {
					handleModalClose();
					store.dispatch(pushNotification({
						title: "Error",
						message: getDeactivateData.Message,
						type: "danger"
					}));
				}
			}
			else {
				handleModalClose();
				store.dispatch(pushNotification({
					title: "Error",
					message: "Please retry.",
					type: "danger"
				}));
			}
		}
		catch (error) {
			console.log("Error getting deactivate agent website subscription: ", error);
		}

		setInactivateModalOpen(false);

	};

	const handleModalClose = () => {
		setIsInActLoading(false);
		setInactivateModalOpen(false);
	};

	return (
		<>
			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isInactivateModalOpen}
				onOpenChange={setInactivateModalOpen}
				onClose={handleModalClose}
				baseClassName="w-[320px] max-w-[320px]"
			>
				<ModalContent>
					{onClose => (
						<>
							<ModalHeaderBar
								tone="destructive"
								icon={<FontAwesomeIcon icon={faPowerOff} />}
								title="Inactivate Website"
								subtitle={agentData.agentName}
								onClose={onClose}
							/>
							<ConfirmBody
								itemName={agentData.expirationDate ? `Expires ${agentData.expirationDate}` : undefined}
								message="Are you sure you want to Inactivate this website?"
							>
								<div className="mt-3 text-[9px] italic text-[#888888]">
									Fees are Nonrefundable through the Expiration Date
								</div>
							</ConfirmBody>
							<ConfirmFooter
								onNo={onClose}
								onYes={handleDeactivateSubscription}
								yesDisabled={isInActLoading}
							/>
						</>
					)}
				</ModalContent>
			</AppModal>
		</>
	);
});

InactivateModal.displayName = "InactivateModal";

export default InactivateModal;
