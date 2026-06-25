"use client";

import React, {
	useState, forwardRef, useImperativeHandle
} from "react";
import { ModalContent } from "@nextui-org/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faUser } from "@fortawesome/free-solid-svg-icons";
import { useAppStore } from "@/store/hooks";

import { pushNotification } from "@/store/slices/NotificationsModule";
import { getLastUpdatedInfo } from "@/src/utils/client-side";
import {
	AppModal, ModalHeaderBar, ConfirmBody, ConfirmFooter
} from "@/components/ui/modal";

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

	const confirmToDeleteOffice = async () => {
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
			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isDeleteOfficeModalOpen}
				onOpenChange={setDeleteOfficeModalOpen}
				baseClassName="w-[340px] max-w-[340px]"
			>
				<ModalContent>
					{onClose => (
						<>
							<ModalHeaderBar
								tone="destructive"
								icon={<FontAwesomeIcon icon={faUser} />}
								title="Delete Office"
								onClose={onClose}
							/>
							<ConfirmBody message="Are you sure you want to delete Office?" />
							<ConfirmFooter
								onNo={onClose}
								onYes={confirmToDeleteOffice}
								yesDisabled={loaderIcon}
							/>
						</>
					)}
				</ModalContent>
			</AppModal>
		</>
	);
});

DeleteOfficeModal.displayName = "DeleteOfficeModal";

export default DeleteOfficeModal;
