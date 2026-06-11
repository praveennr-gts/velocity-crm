"use client";

import React, { 
	useState, forwardRef, useImperativeHandle
} from "react";
import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button
} from "@nextui-org/react";
import { useAppStore } from "@/store/hooks";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPowerOff } from "@fortawesome/free-solid-svg-icons";
import { pushNotification } from "@/store/slices/NotificationsModule";
import LoaderIcon from "@/components/custom/loader/render";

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
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isInactivateModalOpen}
				onOpenChange={setInactivateModalOpen}
				onClose={handleModalClose}
				className="absolute top-32 rounded w-[320px] max-w-[320px] p-0 bg-[#F8F8F8]"
				classNames={{
					closeButton:"text-[#6e7073] font-bold text-[16px] hover:bg-transparent hover:text-[#6e7073]"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form>
								<ModalHeader className="flex items-center justify-between rounded rounded-b-none bg-[#eee] text-sm font-bold h-11 px-[10px] py-[13px]">
									<div className="text-[#6e7073] uppercase flex items-center gap-1">
										<FontAwesomeIcon icon={faPowerOff} fontSize={14} style={{color: "#6e7073"}} /> Inactivate Website
									</div>
								</ModalHeader>
						
								<ModalBody className="p-0 flex-1 gap-0">
									<div className="flex items-center justify-center bg-[#91a1c1] text-white text-xs h-7">
										{agentData.agentName}
									</div>

									<div className="text-center bg-[#f8f8f8] px-5 py-11">
										<div className="text-[#91a1c1] text-[11px] font-bold mb-3">Expires {agentData.expirationDate}</div>
										<div className="text-[#6e7073] text-[10px]">Are you sure you want to Inactivate this website?</div>
									</div>
									<div className="text-center text-[#888888] text-[9px] italic mb-2">Fees are Nonrefundable through the Expiration Date</div>
								</ModalBody>

								<ModalFooter className="flex justify-center bg-[#ccc] h-11 py-2.5">
									<Button 
										type="button"
										disabled={isInActLoading}
										onClick={() => {
											setInactivateModalOpen(false);
										}}
										className={`
											rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[90px] h-6 text-[10px] font-semibold uppercase tracking-widest
											${isInActLoading ? "pointer-events-none" : "cursor-pointer"}
										`}
									>
                                        No
									</Button>
									<Button 
										type="button"
										disabled={isInActLoading}
										onClick={handleDeactivateSubscription}
										className={`
											rounded-sm bg-[#c75353] hover:bg-[#c75353] data-[hover=true]:bg-[#c75353] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[90px] h-6 text-[10px] font-semibold uppercase tracking-widest
											${isInActLoading ? "pointer-events-none" : "cursor-pointer"}
										`}
									>
										{ isInActLoading ? <LoaderIcon color="#fff" /> : "" } Yes
									</Button>
								</ModalFooter>
							</form>
						</>
					)}
				</ModalContent>
			</Modal>
		</>
	);
});

InactivateModal.displayName = "InactivateModal";

export default InactivateModal;

