"use client";

import React, {
	useState, useEffect, useRef, useImperativeHandle, forwardRef
} from "react";

import { useAppStore } from "@/store/hooks";

import {
	ModalContent, ModalBody, Button
} from "@nextui-org/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faRocket } from "@fortawesome/free-solid-svg-icons";

import {
	AppModal, ModalHeaderBar 
} from "@/components/ui/modal";
import StripeSubscriptionRender, { usePurchasePlanModal } from "@/components/stripe-subscription/render";
import { pushNotification } from "@/store/slices/NotificationsModule";

import { Data as HomePageActiveTemplate } from "@/interfaces/components/AgentWebsite/IGetHomePageActiveTemplate";
import { IPreviewPayload } from "@/interfaces/components/AgentWebsite/IPreviewPayload";

import processTemplateData from "@/components/agentmanager/templates/previewTemplateBuilder";
import { customVariablesCSS } from "../settings/customStyles";
import DefaultAgentWebsiteModal, { DefaultAgentWebsiteModalRefHandle } from "./defaultAgentWebsite";
import EditAgentWebsiteModal, { EditAgentWebsiteModalRefHandle } from "./editAgentWebsite";

export type LaunchAgentWebsiteModalRefHandle = {
	open: (_agentName: any) => void;
	close: () => void;
};

type Props = {
	onCreateAgentWebsite: (_data: any) => void;
}

const LaunchAgentWebsiteModal = forwardRef<LaunchAgentWebsiteModalRefHandle, Props>(( {onCreateAgentWebsite}, ref) => {

	const store = useAppStore();
	const [launchModalOpen, setLaunchModalOpen] = useState(false);
	const [agentData, setAgentData] = useState<any>({});
	const [isLoading, setIsLoading] = useState(false);
	const [noTemplate, setNoTemplate] = useState(false);

	//iFrame
	const iframeRef = useRef<any>(null);
	const [fullHeight, setFullHeight] = useState(0);
	const [previewHtml, setPreviewHtml] = useState<any>(null);
	const [pageBackgroundColor, setPageBackgroundColor] = useState<any>(null);
	const [pageTextColor, setPageTextColor] = useState<any>(null);
	const [addBodyClass, setAddBodyClass] = useState("");
	const [removeBodyClass, setRemoveBodyClass] = useState("");

	const {
		purchasePlanModalRef, 
		openPurchasePlanModal
	} = usePurchasePlanModal();

	const editAgentWebsiteRef = useRef<EditAgentWebsiteModalRefHandle>(null);
	const defaultAgentWebsiteRef = useRef<DefaultAgentWebsiteModalRefHandle>(null);

	useImperativeHandle(ref, () => {
		return {
			open: (data) => {
				setAgentData(data);
				setPreviewHtml(null);
				setNoTemplate(false);
				setIsLoading(false);
				setLaunchModalOpen(true);
			},
			close: () => setLaunchModalOpen(false)
		};
	});

	useEffect(() => {
		if (launchModalOpen) {
			getHomePageActiveTemplate();
			sessionStorage.setItem("AgentData", JSON.stringify(agentData));
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [launchModalOpen]);

	const getHomePageActiveTemplate = async () => {
		setIsLoading(true);
		const requestPayload = {};

		try {
			const responseBE = await fetch(
				"/api/agentwebsite/getHomePageActiveTemplate",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (responseBE.ok) {
				const templateResponse = await responseBE.json(),
					activeTemplate = templateResponse?.data?.Data as HomePageActiveTemplate;

				if (activeTemplate) {
					setNoTemplate(false);

					const dataSections = await processTemplateData(activeTemplate);
					const getPageBgColor = activeTemplate.IdCategory.toString() === "1" ? "#000" : "#fff";
					const getPageTextColor = activeTemplate.IdCategory.toString() === "1" ? "#fff" : "#58585a";

					setPageBackgroundColor(getPageBgColor);
					setPageTextColor(getPageTextColor);
					
					if (dataSections) {
						updateBodyClasses(dataSections);
						getWebsitePreviewData(dataSections);
					}
					else {
						setIsLoading(false);
						setLaunchModalOpen(false);
						store.dispatch(pushNotification({
							title: "Error",
							message: "VELOCITY: Cannot process all sections data in required time!",
							type: "danger"
						}));
					}
				}
				else {
					setIsLoading(false);
					setNoTemplate(true);
				}
			}
			else {
				setIsLoading(false);
				setLaunchModalOpen(false);
				store.dispatch(pushNotification({
					title: "Error",
					message: "Please retry.",
					type: "danger"
				}));
			}
		}
		catch(err) {
			console.log(err);
		}
	};

	const getWebsitePreviewData = async (data: IPreviewPayload) => {

		const requestPayload = {
			header: data.header,
			footer: data.footer,
			modules: data.modules,
			collection: data.collection,
			saved: data.saved,
			siteSettings: data.siteSettings
		};

		try {
			const responseBE = await fetch(
				"/api/agentwebsite/getWebsitePreview",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (responseBE.ok) {
				setIsLoading(false);

				const previewHtml = await responseBE.json();
				const iframeHtml = `
					<html>
						<body>
							${previewHtml.data}
						</body>
					</html>
					`;
				setPreviewHtml(iframeHtml);
			}
			else {
				setIsLoading(false);
				setLaunchModalOpen(false);
				store.dispatch(pushNotification({
					title: "Error",
					message: "Please retry.",
					type: "danger"
				}));
			}
		}
		catch(err) {
			console.log(err);
		}
	};

	const handlePostPayment = (data: any) => {
		setLaunchModalOpen(false);
		onCreateAgentWebsite("Start Creating Agent Website");
		store.dispatch(pushNotification({
			title: "Success",
			message: data,
			type: "success"
		}));
	};

	const handleCloseLaunchModal = () => {
		sessionStorage.removeItem("AgentData");
		setPreviewHtml(null);
		setLaunchModalOpen(false);
	};

	const handleiFramePreview = () => {
		const iframe = iframeRef.current;

		if (!iframe) {
			return;
		}

		const doc = iframe.contentDocument || iframe.contentWindow?.document;

		if (!doc) {
			return;
		}

		let styleEl = doc.getElementById("customVariables");

		if (!styleEl) {
			styleEl = doc.createElement("style");
			styleEl.id = "customVariables";
			doc.head.appendChild(styleEl);
		}

		const cleanedCSS = customVariablesCSS
			.replace(/\\n/g, "")
			.replace(/\\t/g, "");

		styleEl.innerHTML = cleanedCSS;

		// Template Category Styles
		doc.documentElement.style.backgroundColor = pageBackgroundColor;
		doc.documentElement.style.color = pageTextColor;
		doc.documentElement.style.pointerEvents = "none";

		doc.body.style.backgroundColor = pageBackgroundColor;
		doc.body.style.color = pageTextColor;

		// Body Classes
		if (addBodyClass) {
			addBodyClass
				.split(" ")
				.filter(Boolean)
				.forEach((cls: string) => doc.body.classList.add(cls));
		}

		if (removeBodyClass) {
			removeBodyClass
				.split(" ")
				.filter(Boolean)
				.forEach((cls: string) => doc.body.classList.remove(cls));
		}

		requestAnimationFrame(() => {
			const fullHeight = Math.max(
				doc.body.scrollHeight,
				doc.documentElement.scrollHeight
			);

			setFullHeight(fullHeight * 0.5);
		});
	};

	const defaultParams = {
		idAgent: agentData.IdAgent,
		agentName: agentData.AgentName,
		planType: "MonthlyBrokerAgentWebsite",
		isSSL: true,
		promoCode: "",
		isEmailToAgent: true,
		productName: "Broker Agent Website",
		productType: 4
	};

	const PreviewLoader = () => {
		if (isLoading) {
			return (
				<div className="flex items-center justify-center h-full bg-[#000] opacity-40 text-white text-center font-sans w-full">											
					<div className="flex flex-col items-center">
						<p className="mb-2 text-[11px]">Loading Preview, Please Wait</p>
						<div className="flex space-x-1">
							<span className="w-2.5 h-2.5 bg-white rounded-full animate-pulse [animation-delay:0s]"></span>
							<span className="w-2.5 h-2.5 bg-white rounded-full animate-pulse [animation-delay:0.2s]"></span>
							<span className="w-2.5 h-2.5 bg-white rounded-full animate-pulse [animation-delay:0.4s]"></span>
						</div>
					</div>
				</div>
			);
		}

		if (noTemplate) {
			return (
				<div className="relative flex items-center justify-center h-full w-full">
					<div
						className="absolute inset-0 w-full h-full bg-cover bg-no-repeat blur-md"
						style={{
							backgroundImage:
								"url(https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/templates/5/v1.png)"
						}}
					/>

					<div className="relative">
						<div className="text-sm uppercase text-white drop-shadow-[1px_1px_2px_black] mb-3">
							There is no active homepage template on your website!
						</div>
						<div className="text-center">
							<Button
								className="rounded-md bg-[#91a1c1] hover:bg-[#ffc70d] data-[hover=true]:bg-[#ffc70d] data-[hover=true]:opacity-100 
								text-[#ffffff] text-center hover:text-[#000c5b] px-[10px] py-[5px] 
								min-w-[92px] h-[26px] text-[10px] font-semibold font-sans uppercase tracking-widest"
								onClick={handleCreateDesign}
							>
								Create Design
							</Button>
						</div>
					</div>
				</div>
			);
		}

		return null;
	};

	const handleCreateDesign = () => {
		setLaunchModalOpen(false);
		defaultAgentWebsiteRef.current?.open();
	};

	const handlePurchase = () => {
		const data = sessionStorage.getItem("AgentData");
		if (data) {
			const parseData = JSON.parse(data),
				defaultParams = {
					idAgent: parseData.IdAgent,
					agentName: parseData.AgentName,
					planType: "MonthlyBrokerAgentWebsite",
					isSSL: true,
					promoCode: "",
					isEmailToAgent: true,
					productName: "Broker Agent Website",
					productType: 4
				};

			openPurchasePlanModal(defaultParams, false);
			sessionStorage.removeItem("AgentData");
		}
	};

	const updateBodyClasses = (data: IPreviewPayload) => {
		const classesToAdd = [];
		const classesToRemove = [];

		const isFixedHeader = data.header?.props?.styles?.headerContainerPosition === "fixed";
		const isTransparentHeader = data.header?.props?.properties?.background_type === "transparent";

		if (isFixedHeader) {
			classesToAdd.push("fixed-header");
		}
		else {
			classesToRemove.push("fixed-header");
		}

		if (isTransparentHeader) {
			classesToAdd.push("fixed-transparent-header");
		}
		else {
			classesToRemove.push("fixed-transparent-header");
		}

		if (classesToAdd.length > 0) {
			const addCls = classesToAdd.join(" ");
			setAddBodyClass(addCls);
		}

		if (classesToRemove.length > 0) {
			const removeCls = classesToRemove.join(" ");
			setRemoveBodyClass(removeCls);
		}
	};

	return (
		<>
			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={launchModalOpen}
				onOpenChange={setLaunchModalOpen}
				onClose={handleCloseLaunchModal}
				baseClassName="w-[722px] max-w-[722px]"
			>
				<ModalContent>
					{onClose => (
						<>
							<div className="flex flex-col min-h-0 flex-1 overflow-hidden">
								<ModalHeaderBar
									icon={<FontAwesomeIcon icon={faRocket} style={{
										transform: "rotate(-45deg)"
									}} />}
									title="Agent Website"
									subtitle={agentData.AgentName}
									onClose={onClose}
								/>

								{previewHtml && (
									<div className="flex items-center justify-end gap-2 bg-[var(--modal-card-header)] border-b border-[var(--border)] px-[18px] py-2">
										<Button
											type="button"
											disableRipple
											className="rounded-[var(--radius-control)] border border-[var(--primary)] bg-white text-[var(--primary)] hover:!bg-[var(--primary)] hover:!text-white data-[hover=true]:!bg-[var(--primary)] data-[hover=true]:!text-white min-w-[83px] h-7 text-[10px] font-bold uppercase tracking-[.04em] transition-colors"
											onClick={() => {
												setLaunchModalOpen(false);
												editAgentWebsiteRef.current?.open(agentData);
											}}
										>
											Edit
										</Button>

										<Button
											type="button"
											disableRipple
											className="rounded-[var(--radius-control)] bg-[var(--primary)] hover:!bg-[var(--primary-hover)] data-[hover=true]:!bg-[var(--primary-hover)] data-[hover=true]:opacity-100 text-white min-w-[83px] h-7 text-[10px] font-bold uppercase tracking-[.04em] transition-colors"
											onClick={() => openPurchasePlanModal(defaultParams, false)}
										>
											Launch
										</Button>
									</div>
								)}

								<ModalBody
									className="bg-[#ccc] p-0 min-h-0 flex-1 overflow-hidden w-[722px] max-w-[722px]"
								>
									{previewHtml ? (
										<>
											<div
												style={{
													height: `${fullHeight}px`
												}}>
												<iframe
													ref={iframeRef}
													srcDoc={previewHtml}
													onLoad={handleiFramePreview}
													className="w-[1440px] min-h-[1100px] scale-50 origin-top-left border-none block"
												/>
											</div>
										</>
									) :
										(
											<PreviewLoader />
										)
									}
								</ModalBody>

								<div className="flex justify-center bg-[var(--modal-footer)] border-t border-[var(--border)] px-6 py-[14px]">
									<Button
										type="button"
										disableRipple
										className="h-[34px] min-w-[96px] px-7 rounded-[var(--radius-button)] border border-[var(--modal-btn-border)] bg-[var(--modal-btn-bg)] text-[var(--modal-btn-text)] text-[11px] font-semibold uppercase tracking-[.04em] transition-colors hover:!bg-[var(--primary)] hover:!text-white hover:!border-[var(--primary)] data-[hover=true]:!bg-[var(--primary)] data-[hover=true]:!text-white data-[hover=true]:!border-[var(--primary)]"
										onClick={handleCloseLaunchModal}
									>
										Close
									</Button>
								</div>
							</div>
						</>
					)}
				</ModalContent>
			</AppModal>
			
			<EditAgentWebsiteModal
				ref={editAgentWebsiteRef}
				type="editandpurchase"
				onPurchase={handlePurchase}
			/>

			<StripeSubscriptionRender
				purchasePlanModalRef={purchasePlanModalRef}
				onPostPayment={handlePostPayment}
				onInValidSubscription={handleCloseLaunchModal}
			/>

			<DefaultAgentWebsiteModal
				ref={defaultAgentWebsiteRef}
			/>
		</>
	);
});

LaunchAgentWebsiteModal.displayName = "LaunchAgentWebsiteModal";

export default LaunchAgentWebsiteModal;
