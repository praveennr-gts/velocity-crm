"use client";

import React, { 
	useState, FormEvent
} from "react";
import { useAppStore } from "@/store/hooks";
import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button
} from "@nextui-org/react";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faClose, faUser
} from "@fortawesome/free-solid-svg-icons";

import { pushNotification } from "@/store/slices/NotificationsModule";
import Loader from "@/components/custom/loader/render";
import { getLastUpdatedInfo } from "@/src/utils/client-side";

export default function DeleteMLSModal ({
	idWebsite,
	idMls,
	isDeleteMLSConfirmed
}: {
	idWebsite: number,
	idMls: number
	isDeleteMLSConfirmed: any
}) {

	const store = useAppStore();
	const lastUpdatedInfo = getLastUpdatedInfo();

	const [isDeleteMLSModalOpen, setDeleteMLSModalOpen] = useState(false);
	const [loaderIcon, setLoaderIcon] = useState(false);

	const handleDelete = async () => {
		setDeleteMLSModalOpen(true);
	};

	const confirmToDeleteMLS = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();

		setLoaderIcon(true);

		const requestPayload = {
			idWebsite: idWebsite,
			idMLS: idMls,
			dataToSend: {
				meta: lastUpdatedInfo
			}
		};

		try {
			const response = await fetch(
				"/api/mlsintegration/deleteMLS",
				{
					method: "DELETE",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (response.ok) {
				const paramsToDB = {
					IdMLS: idMls
				};

				isDeleteMLSConfirmed(idWebsite, "DeleteMLS");
				setLoaderIcon(false);
				setDeleteMLSModalOpen(false);
				deleteMLSInDB(paramsToDB);
			}
			else {
				setLoaderIcon(false);
				console.error("Failed to delete MLS");
			}
		}
		catch (error) {
			setLoaderIcon(false);
			console.error("Error deleting MLS:", error);
		}
	};

	const deleteMLSInDB = async(requestPayload: any) => {
		try {
			const response = await fetch(
				"/api/mlsintegration/deleteMLSFromDB",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (response.ok) {
				store.dispatch(pushNotification({
					title: "MLS Integration",
					message: "MLS Deleted Successfully",
					type: "success"
				}));
			}
			else {
				store.dispatch(pushNotification({
					title: "MLS Integration",
					message: "MLS Not Deleted Successfully",
					type: "danger"
				}));
			}
		}
		catch (error) {
			console.error("Error deleting MLS from DB:", error);
		}
	};

	return (
		<>
			<div 
				className="text-[#92a2c1] font-bold cursor-pointer hover:text-[#5a6573]"
				onClick={handleDelete}
			>
				<FontAwesomeIcon icon={faClose} color="#fff" size="sm" style={{
					fontSize: "12px", fontWeight: "bolder"
				}} />
			</div>

			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isDeleteMLSModalOpen}
				onOpenChange={setDeleteMLSModalOpen}
				className="absolute top-0 rounded w-[340px] max-w-[340px]"
				classNames={{
					closeButton:"text-[#000000] font-bold text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form
								onSubmit={confirmToDeleteMLS}
							>
								<ModalHeader className="flex flex-col justify-center gap-1 bg-[#e7e7e8] text-sm font-bold h-[45px] px-[10px] py-[13px]">
									<>
										<div className="text-[#5f5f5f] uppercase">
											<FontAwesomeIcon icon={faUser} /> Delete MLS
										</div>
									</>
								</ModalHeader>
						
								<ModalBody className="bg-[#f9f9f9] p-0">
									<div className="flex min-h-[119px] content-center justify-center flex-wrap text-center text-xs text-[#707070]">
										Are you sure want to delete MLS?
									</div>                            
								</ModalBody>

								<ModalFooter className="flex justify-center bg-[#ccc] h-11 py-2.5">
									<Button 
										onClick={() => setDeleteMLSModalOpen(false)}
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
}
