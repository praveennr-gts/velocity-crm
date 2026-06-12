"use client";

import React, { useState } from "react";
import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button
} from "@nextui-org/react";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faTrash, faUser
} from "@fortawesome/free-solid-svg-icons";

export default function deletePressModal ({
	pressId,
	isDeletePressConfirmed
}: {
    pressId: any,
	isDeletePressConfirmed: any
}) {

	const [isDeletePressModalOpen, setDeletePressModalOpen] = useState(false);

	const handleDelete = () => {
		setDeletePressModalOpen(true);
	};

	const confirmToDeletePress = () => {
		isDeletePressConfirmed(pressId);
		setDeletePressModalOpen(false);
	};


	return (
		<>
			<Button
				radius="none"
				title="Delete Press"
				aria-label="Delete Press"
				className={"bg-[#a2a2a2] hover:bg-[#000c57] p-[5px] rounded-sm min-w-92 h-[25px] w-[25px]"}
				onPress={handleDelete}
			>
				<FontAwesomeIcon icon={faTrash} color="#fff" size="xs" />
			</Button>

			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isDeletePressModalOpen}
				onOpenChange={setDeletePressModalOpen}
				className="absolute top-0 rounded w-[340px] max-w-[340px]"
				classNames={{
					closeButton:"text-[#000000] font-bold text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form>
								<ModalHeader className="flex flex-col justify-center gap-1 bg-[#e7e7e8] text-sm font-bold h-[45px] px-[10px] py-[13px]">
									<>
										<div className="text-[#5f5f5f] uppercase">
											<FontAwesomeIcon icon={faUser} /> Delete Press
										</div>
									</>
								</ModalHeader>
						
								<ModalBody className="bg-[#f9f9f9] p-0">
									<div className="flex min-h-[119px] content-center justify-center flex-wrap text-center text-xs text-[#707070]">
										Are you sure want to delete Press?
									</div>                            
								</ModalBody>

								<ModalFooter className="flex justify-center bg-[#ccc] h-11 py-2.5">
									<Button 
										onClick={() => setDeletePressModalOpen(false)}
										className="rounded-sm bg-[#5b5b5b] hover:bg-[#5b5b5b] data-[hover=true]:bg-[#5b5b5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[24px] text-[10px] font-semibold uppercase tracking-widest"
									>
										Cancel
									</Button>
									<Button 
										type="button"
										onClick={confirmToDeletePress}
										className="rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[24px] text-[10px] font-semibold uppercase tracking-widest"
									>
										Delete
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
