"use client";

import React, {
	useState, useRef, useImperativeHandle, forwardRef
} from "react";
import {
	Modal, ModalContent, ModalHeader, ModalBody
} from "@nextui-org/react";
import { useSession } from "next-auth/react";
import { IAuthUser } from "@/interfaces/global/IAuthUser";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faRocket } from "@fortawesome/free-solid-svg-icons";
import { modalFixClassNames } from "@/lib/ui/modalLayout";

export type DefaultAgentWebsiteModalRefHandle = {
	open: () => void;
	close: () => void;
};

const DefaultAgentWebsiteModal = forwardRef<DefaultAgentWebsiteModalRefHandle>((_props, ref) => {

	const {	data } = useSession();
	const [loaderIcon, setLoaderIcon] = useState(false);
	const [isIframeOpen, setIframeOpen] = useState(false);
	const [iframeUrl, setIframeUrl] = useState<any>(null);
	const iframeRef = useRef<any>(null);
	const currentEnv = process.env.NEXT_PUBLIC_ENV;

	useImperativeHandle(ref, () => {
		return {
			open: () => {
				handleDefaultWebsite();
			},
			close: () => setIframeOpen(false)
		};
	});

	const handleDefaultWebsite = () => {
		setLoaderIcon(true);
		const user =  data?.user as IAuthUser;

		let websiteUrl;

		if (currentEnv === "local") {
			websiteUrl = "https://local.velocity.gabriels.net/impersonate/" + user.id + "/AdvancedAgentWebsite#homepage-hide-header";
		}
		else if (currentEnv === "staging") {
			websiteUrl = "https://crm-dev.gabriels.net/impersonate/" + user.id + "/AdvancedAgentWebsite#homepage-hide-header";
		}
		// TODO: Need to check with team for the Default Website URL formation in Production

		setIframeUrl(websiteUrl);
		setIframeOpen(true);
	};

	const PreviewLoader = () => (
		<div className="flex items-center justify-center h-full bg-[#000] opacity-40 text-white text-center font-sans w-full">											
			<div className="flex flex-col items-center">
				<p className="mb-2 text-[11px]">Loading Experience, Please Wait</p>
				<div className="flex space-x-1">
					<span className="w-2.5 h-2.5 bg-white rounded-full animate-pulse [animation-delay:0s]"></span>
					<span className="w-2.5 h-2.5 bg-white rounded-full animate-pulse [animation-delay:0.2s]"></span>
					<span className="w-2.5 h-2.5 bg-white rounded-full animate-pulse [animation-delay:0.4s]"></span>
				</div>
			</div>
		</div>
	);

	return (
		<>
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isIframeOpen}
				onOpenChange={setIframeOpen}
				size="full"
				classNames={{
					...modalFixClassNames,
					closeButton:"text-white font-bold text-[20px] hover:bg-transparent hover:text-white"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form className="flex flex-col h-full">
								<ModalHeader className="grid grid-cols-3 items-center bg-black text-sm font-bold h-[45px] px-[10px] py-[13px]">
									<div className="text-white uppercase flex items-center gap-2">
										<FontAwesomeIcon icon={faRocket} fontSize={18} style={{
											transform: "rotate(-45deg)", color: "#92a1c1"
										}} /> Agent Website
									</div>

									<div className="text-white uppercase text-center">
										Default Agent Website
									</div>
								</ModalHeader>

								<ModalBody className="bg-[#ccc] p-0 flex h-full items-center justify-center">
									{iframeUrl && isIframeOpen && (
										<>
											{loaderIcon && (
												<PreviewLoader />
											)}

											<iframe
												ref={iframeRef}
												src={iframeUrl}
												className="w-full h-full bg-[#ccc]"
												onLoad={() => setLoaderIcon(false)}
												style={{ display: loaderIcon ? "none" : "block" }}
											/>
										</>
									)}
								</ModalBody>
							</form>
						</>
					)}
				</ModalContent>
			</Modal>
		</>
	);
});

DefaultAgentWebsiteModal.displayName = "DefaultAgentWebsiteModal";

export default DefaultAgentWebsiteModal;
