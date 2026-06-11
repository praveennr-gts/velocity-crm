"use client";

import React, {
	useState, FormEvent, forwardRef, useImperativeHandle
} from "react";
import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button
} from "@nextui-org/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faUser } from "@fortawesome/free-solid-svg-icons";
import { useAppStore } from "@/store/hooks";

import { pushNotification } from "@/store/slices/NotificationsModule";
import Loader from "@/components/custom/loader/render";
import { getLastUpdatedInfo } from "@/src/utils/client-side";

export type DeleteOfficeModalRefHandle = {
	open: (_data: any) => void;
	close: () => void;
};

type ModalProps = {
	idWebsite: any,
	isOfficeDeleted: (_status: boolean) => void;
};

const DeleteOfficeModal = forwardRef<DeleteOfficeModalRefHandle, ModalProps>(({
	idWebsite, isOfficeDeleted
}, ref) => {

	const store = useAppStore();
	const lastUpdatedInfo = getLastUpdatedInfo();

	const [isDeleteOfficeModalOpen, setDeleteOfficeModalOpen] = useState(false);
	const [officeData, setOfficeData] = useState<any|null>();

	const [loaderIcon, setLoaderIcon] = useState(false);

	useImperativeHandle(ref, () => {
		return {
			open: (data: any) => {
				setOfficeData(data);
				setDeleteOfficeModalOpen(true);
			},
			close: () => setDeleteOfficeModalOpen(false)
		};
	});

	const confirmToDeleteOffice = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();

		setLoaderIcon(true);

		const requestPayload = {
			idWebsite: idWebsite,
			idOffice: officeData.officeId,
			dataToSend: {
				meta: lastUpdatedInfo
			}
		};

		try {
			const response = await fetch(
				"/api/mlsintegration/deleteOffice",
				{
					method: "DELETE",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				}
			);

			if (response.ok) {
				const responseBE = await response.json(),
					result = JSON.parse(responseBE.data);

				result.IdMlsOffice = officeData.mlsOfficeId;

				getRealTimeDataSyncStatus(result);
			}
			else {
				setLoaderIcon(false);
				console.error("Failed to delete Office");
			}
		}
		catch (error) {
			setLoaderIcon(false);
			console.error("Error deleting Office:", error);
		}
	};

	const getRealTimeDataSyncStatus = async function (result: any) {
		const realTimeSyncInterval = setInterval(async function () {
			const requestPayload = {
				idWebsite: result.IdWebsite,
				messageId: result.MessageId
			};

			try {
				const response = await fetch(
					"/api/helpers/getRealTimeDataSyncStatus",
					{
						method: "POST",
						headers: {
							"Content-Type": "application/json"
						},
						body: JSON.stringify(requestPayload)
					}
				);
	
				if (response.ok) {
					const responseBE = await response.json(),
						syncResult = responseBE.data;

					if (syncResult?.Status === "Completed") {
						clearInterval(realTimeSyncInterval);
						deleteOfficeInDB(result);

						setLoaderIcon(false);
						setDeleteOfficeModalOpen(false);
						isOfficeDeleted(true);

						store.dispatch(pushNotification({
							title: "MLS Integration",
							message: "Office Deleted Successfully",
							type: "success"
						}));
					}
				}
				else {
					setLoaderIcon(false);
					clearInterval(realTimeSyncInterval);
					store.dispatch(pushNotification({
						title: "Error",
						message: "Please retry.",
						type: "danger"
					}));
				}
			}
			catch (error) {
				console.error("Error syncing realtime:", error);
			}
		}, 2000);
	};

	const deleteOfficeInDB = async function (result: any) {
		const requestPayload = {
			action: "DeleteOffice",
			dataToSend: {
				IdOffice: result.IdMlsOffice
			}
		};

		try {
			const response = await fetch(
				"/api/mlsintegration/saveOfficeToDB",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				}
			);

			if (!response.ok) {
				console.error("Failed deleting office from DB");
			}
		}
		catch (error) {
			console.error("Error deleting Office from DB:", error);
		}
	};

	return (
		<>
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isDeleteOfficeModalOpen}
				onOpenChange={setDeleteOfficeModalOpen}
				className="absolute top-0 rounded w-[340px] max-w-[340px]"
				classNames={{
					closeButton:"text-[#000000] font-bold text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form
								onSubmit={confirmToDeleteOffice}
							>
								<ModalHeader className="flex flex-col justify-center gap-1 bg-[#e7e7e8] text-sm font-bold h-[45px] px-[10px] py-[13px]">
									<>
										<div className="text-[#5f5f5f] uppercase">
											<FontAwesomeIcon icon={faUser} /> Delete Office
										</div>
									</>
								</ModalHeader>
						
								<ModalBody className="bg-[#f9f9f9] p-0">
									<div className="flex min-h-[119px] content-center justify-center flex-wrap text-center text-xs text-[#707070]">
										Are you sure want to delete Office?
									</div>
								</ModalBody>

								<ModalFooter className="flex justify-center bg-[#ccc] h-11 py-2.5">
									<Button 
										onClick={() => setDeleteOfficeModalOpen(false)}
										className="rounded-sm bg-[#5b5b5b] hover:bg-[#5b5b5b] data-[hover=true]:bg-[#5b5b5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[24px] text-[10px] font-semibold uppercase tracking-widest"
									>
										Cancel
									</Button>
									<Button 
										type="submit"
										disabled={loaderIcon}
										className="rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[24px] text-[10px] font-semibold uppercase tracking-widest"
									>
										{ loaderIcon ? <Loader /> : "" } Delete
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

DeleteOfficeModal.displayName = "DeleteOfficeModal";

export default DeleteOfficeModal;
