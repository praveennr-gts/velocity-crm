
"use client";

import React, {
	forwardRef, useImperativeHandle, useState
} from "react";
import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button
} from "@nextui-org/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

export type PromptModalRefHandle = {
    open: () => void;
    close: () => void;
};

type ModalProps = {
    promptIcon: any,
    promptTitle: string,
    promptMessage: string
};

const PromptModal = forwardRef<PromptModalRefHandle, ModalProps>(( {
	promptIcon, promptTitle, promptMessage
}, ref) => {

	const [promptModalOpen, setPromptModalOpen] = useState(false);

	useImperativeHandle(ref, () => {
		return {
			open: () => setPromptModalOpen(true),
			close: () => setPromptModalOpen(false)
		};
	});

	return (
		<>
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={promptModalOpen}
				onOpenChange={setPromptModalOpen}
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
									<div className="text-[#5f5f5f] uppercase">
										<FontAwesomeIcon icon={promptIcon} /> {promptTitle}
									</div>
								</ModalHeader>
                        
								<ModalBody className="bg-[#f9f9f9] p-4">
									<div className="flex min-h-[119px] content-center justify-center flex-wrap text-justify text-xs text-[#707070]">
										{ promptMessage }
									</div>                            
								</ModalBody>

								<ModalFooter className="flex justify-center bg-[#ccc] h-11 py-2.5">
									<Button 
										onClick={() => setPromptModalOpen(false)}
										className="rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[24px] text-[10px] font-semibold uppercase tracking-widest"
									>
                                        Ok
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

PromptModal.displayName = "PromptModal";

export default PromptModal;
