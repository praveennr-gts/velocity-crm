"use client";

import React, {
	useState, useEffect, useRef, useImperativeHandle, forwardRef
} from "react";
import {
	ModalContent, ModalBody, ModalFooter, Button, RadioGroup, Radio, Divider, Checkbox, Tooltip
} from "@nextui-org/react";
import { useAppSelector } from "@/store/hooks";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faCheck, faGlobe, faSpinner
} from "@fortawesome/free-solid-svg-icons";
import { IGetPaymentTypes } from "@/interfaces/components/StripePayments/IGetPaymentTypes";
import InactivateModal, { InactivateModalRefHandle } from "@/components/stripe-subscription/modals/inactivateWebsite";
import LoaderIcon from "@/components/custom/loader/render";
import {
	AppModal, ModalHeaderBar
} from "@/components/ui/modal";

export type PurchasePlanModalRefHandle = {
	open: (_defaultParams: any, _isChangePlan: boolean) => void;
	close: () => void;
	fallback: () => void;
};

interface Props {
	onAcceptPlan: (_type: any) => void;
	onPostDeactivate: (_data: any) => void;
}

const checkboxClassNames = {
	base: "opacity-100 data-[disabled=true]:opacity-100",
	wrapper: `
		bg-white
		before:border
		before:border-[#ccc]
		data-[selected=true]:bg-white
		after:bg-white
		data-[selected=true]:after:bg-white
		after:border
		after:border-[#ccc]
		group-data-[pressed=true]:scale-100
		after:scale-100
		transition-none
		after:transition-none
	`,
	icon: "text-[#91a1c1] [&>polyline]:stroke-[5]"
};

const PurchasePlanModal = forwardRef<PurchasePlanModalRefHandle, Props>(({
	onAcceptPlan, onPostDeactivate
}, ref) => {

	const [purchasePlanModalOpen, setPurchasePlanModalOpen] = useState(false);
	const [isLoading, setIsLoading] = useState(false);
	const [purchaseOptions, setPurchaseOptions] = useState<any>({});

	// Get List of Payment Types
	const [purchasePlanType, setPurchasePlanType] = useState<any>([]);
	const [sslCost, setSSLCost] = useState<any>(0);

	// Plan Change Modal
	const [initialPlan, setInitialPlan] = useState<any>({});
	const [planChangeModal, setPlanChangeModal] = useState(false);
	const [isPlanUnChanged, setIsPlanUnChanged] = useState(true);
	const inactivateRef = useRef<InactivateModalRefHandle>(null);

	// Promo Validation and Status Checks
	const [promoLoading, setPromoLoading] = useState(false);
	const [promoStatus, setPromoStatus] = useState("idle");
	const [promoStatusText, setPromoStatusText] = useState("");
	const [isPromoInValid, setIsPromoInValid] = useState(false);

	const getPaymentTypes = useAppSelector(state => state.getPaymentTypes) as IGetPaymentTypes,
		paymentTypes = getPaymentTypes?.Data?.paymentTypes;

	useImperativeHandle(ref, () => {
		return {
			open: (params, isChangePlan) => {
				if (isChangePlan) {
					setPlanChangeModal(true);
					setInitialPlan(params);
				}
				setPurchaseOptions(params);
				getPaymentPlans(params.productName);
				setPromoStatusText("");
				setPurchasePlanModalOpen(true);
			},
			close: () => {
				setIsLoading(false);
				resetFormData();
			},
			fallback: () => {
				setIsLoading(false);
			}
		};
	});

	const getPaymentPlans = (productName: string) => {
		if (productName === "Broker Agent Website") {
			const planType = paymentTypes?.filter(data => data.PackageType === "MonthlyBrokerAgentWebsite" || data.PackageType === "AnnualBrokerAgentWebsite");
			const sslData = paymentTypes?.filter(data => data.PackageType === "BrokerAgentWebsiteSSLCertificate");
			const sslCost = sslData?.map(a => a.Cost);
			setPurchasePlanType(planType);
			setSSLCost(sslCost);
		}		
	};

	useEffect(() => {
		// To set a default Payment Plan Type - Monthly or Annual based on dynamic Products when opening this modal
		if (purchasePlanType?.[0]?.PackageType) {
			setPurchaseOptions((prev: any) => {
				return {
					...prev,
					planType: planChangeModal ? purchaseOptions.planType : purchasePlanType?.[0]?.PackageType
				};
			});
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [purchasePlanType, planChangeModal]);

	useEffect(() => {
		if (purchaseOptions.promoCode === "") {
			setPromoStatus("idle");
			setIsPromoInValid(false);
		}

		if (purchaseOptions.promoCode !== "") {
			if (promoStatus === "valid") {
				setIsPromoInValid(false);
			}
			else if (promoStatus !== "valid") {
				setIsPromoInValid(true);
			}
		}
	}, [purchaseOptions.promoCode, promoStatus]);

	useEffect(() => {
		if (JSON.stringify(initialPlan) === JSON.stringify(purchaseOptions)) {
			setIsPlanUnChanged(true);
		}
		else {
			setIsPlanUnChanged(false);
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [purchaseOptions]);

	const inputsChangeHandler = (event: any) => {
		let {
			name, value 
		} = event.target;

		if (event.target.name === "isSSL" || event.target.name === "isEmailToAgent") {
			setPurchaseOptions((prevValues: any) => {
				return {
					...prevValues, [name]: event.target.name === "isSSL" ? !purchaseOptions.isSSL : !purchaseOptions.isEmailToAgent
				};
			});
		}
		else {
			setPurchaseOptions((prevValues: any) => {
				return {
					...prevValues, [name]: value 
				};
			});
		}

		if (event.target.name === "promoCode") {
			setPromoStatus("idle");
			setPromoStatusText("");
		}
	};

	const checkPromoCodeStatus = async (data: string) => {
		if (data !== "") {
			const promoCode = data.toUpperCase();
			setPromoLoading(true);

			try {
				const requestPayload = {
					promocode: promoCode
				};

				const response = await fetch(
					"/api/stripepayments/checkPromocodeAvailability",
					{
						method: "POST",
						headers: {
							"Content-Type": "application/json"
						},
						body: JSON.stringify(requestPayload)
					});

				if (response.ok) {
					setPromoLoading(false);
					const promoResponse = await response.json(),
						promoData = promoResponse.data;

					if (promoData.Status) {
						const success = promoCode + " is valid";
						setPromoStatus("valid");
						setPromoStatusText(success);
					}
					else {
						const error = promoCode + " is invalid";
						setPromoStatus("invalid");
						setPromoStatusText(error);
					}				
				}
				else {
					setPromoLoading(false);
					console.error("Failed to get promo code status");
					return false;
				}
			}
			catch (error) {
				setPromoLoading(false);
				console.error("Error getting on promo code status:", error);
				return false;
			}
		}
	};

	const resetFormData = () => {
		setPurchasePlanModalOpen(false);
		setPurchaseOptions((prevValues: any) => {
			return {
				...prevValues,
				planType: purchasePlanType[0].PackageType,
				isSSL: true,
				promoCode: "",
				isEmailToAgent: true
			};
		});
	};

	const handleDeactivate = (data: any) => {
		onPostDeactivate(data);
	};

	const getPromoBtnBgColor = () => {
		if (purchaseOptions.promoCode === "") {
			return "bg-[#888888]";
		}
		if (promoStatus === "idle") {
			return "bg-[#91a1c1]";
		}
		if (promoStatus === "valid") {
			return "bg-[#6ab785]";
		}
		if (promoStatus === "invalid"){
			return "bg-[#c14e4e]";
		}

		return "bg-[#888888]";
	};

	return (
		<>
			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={purchasePlanModalOpen}
				onOpenChange={setPurchasePlanModalOpen}
				onClose={resetFormData}
				baseClassName="w-[320px] max-w-[320px]"
			>
				<ModalContent>
					{() => (
						<>
							<div className="flex flex-col min-h-0 flex-1 overflow-hidden">
								<ModalHeaderBar
									icon={<FontAwesomeIcon icon={faGlobe} />}
									title="Agent Website"
									subtitle={purchaseOptions.agentName}
									onClose={resetFormData}
								/>

								<ModalBody className="bg-[var(--modal-body)] px-6 py-5 min-h-0 flex-1 overflow-y-auto gap-0">
									<div className="text-[var(--text-label)] text-[11px] font-semibold tracking-[.5px] mb-2 uppercase">Payment Plan</div>
									<RadioGroup
										name="planType"
										defaultValue={purchaseOptions.planType}
										value={purchaseOptions.planType} onChange={inputsChangeHandler}
											
									>
										{purchasePlanType.filter((data: any) => {
											if (
												planChangeModal &&
													initialPlan.planType.includes("Annual") &&
													data.PackageType.includes("Month")
											) {
												return false;
											}
											return true;
										})
											.map((data: any) => {

												const label = (
													<div className="text-[#6e7073] text-xs cursor-default">
														{data.DisplayName.split(" ")[0]}: ${data.Cost.toFixed(2)}
													</div>
												);

												return (
													<Radio
														key={data.IdPaymentType}
														value={data.PackageType}
														size="sm"
														classNames={{
															wrapper: "border-1 border-[#ccc] group-data-[selected=true]:border-[#ccc] my-0.5",
															control: "bg-[#91a1c1] group-data-[selected=true]:bg-[#91a1c1]"
														}}
													>
														{planChangeModal && data.PackageType.includes("Annual") && initialPlan.planType.includes("Month") ? (
															<Tooltip 
																content="The Annual Plan will start immediately"
																showArrow={true}
																classNames={{
																	base: ["before:bg-[#6e7073]"],
																	content: ["rounded-sm bg-[#6e7073] text-[11px] text-[#eee] py-1"]
																}}
															>
																{label}
															</Tooltip>
														) : (
															label
														)}
													</Radio>
												);
											})}
										{/*purchaseOptions.planType*/}
									</RadioGroup>

									<Divider className="my-4" />

									<div className="text-[var(--text-label)] text-[11px] font-semibold tracking-[.5px] mb-2 uppercase">Domain Name</div>
									<Checkbox 
										name="isSSL"
										size="sm"
										radius="none"
										disableAnimation={true}
										classNames={checkboxClassNames}
										isSelected={purchaseOptions.isSSL}
										isDisabled={initialPlan.isSSL}
										onChange={inputsChangeHandler}
									>
										<div className="text-[#6e7073] text-xs cursor-default">SSL Certificate: ${Number(sslCost).toFixed(2)}</div>
									</Checkbox>

									{planChangeModal ? (
										<>
											<Divider className="my-4" />
											<div className="text-[var(--text-label)] text-[11px] font-semibold tracking-[.5px] mb-2 uppercase">Expiration Date</div>
											<div className="text-[#6e7073] text-[11px]">
												{purchaseOptions.expirationDate}
											</div>
										</>
									) :
										<>
											<Divider className="my-4" />
											<div className="text-[var(--text-label)] text-[11px] font-semibold tracking-[.5px] mb-2 uppercase">Promo Code</div>
											<div className="flex items-center justify-between mb-1">
												<input
													type="text"
													name="promoCode"
													value={purchaseOptions.promoCode}
													onChange={inputsChangeHandler}
													className="mr-2 px-3 w-full h-[35px]
														border border-[var(--border)]
														outline-none transition-colors focus:border-[var(--primary)]
														text-[13px] text-[var(--text-input)] bg-white rounded-[var(--radius-control)]
														placeholder:text-[var(--placeholder)] uppercase"
												/>
												<Button
													type="button" 
													className={
														`flex items-center rounded-[var(--radius-control)] p-2 h-[35px] min-w-[34px]
															${getPromoBtnBgColor()}
															${purchaseOptions.promoCode === "" || promoStatus === "valid" || promoStatus === "invalid" ? "cursor-default pointer-events-none" : ""}
														`}
													onClick={() => checkPromoCodeStatus(purchaseOptions.promoCode)}
												>
													<FontAwesomeIcon icon={promoLoading ? faSpinner : faCheck} 
														style={{
															color: "#ffffff", fontSize: "16px", fontWeight: "bold"
														}}
													/>
												</Button>
											</div>
											<div className={`
													text-xs
													${promoStatus === "valid" ? "text-[#6ab785]" : "text-[#c14e4e]"}
												`}>
												{promoStatus === "idle" ? "" : promoStatusText}
											</div>

											<Divider className="my-4" />
											<Checkbox
												name="isEmailToAgent"
												size="sm"
												radius="none"
												isSelected={purchaseOptions.isEmailToAgent}
												onChange={inputsChangeHandler}
												classNames={checkboxClassNames}
											>
												<div className="text-[#6e7073] text-xs cursor-default">Email Agent with Link to their New Website and Access to Design Studio Tools</div>
											</Checkbox>
										</>
									}
								</ModalBody>

								<ModalFooter className="bg-[var(--modal-footer)] border-t border-[var(--border)] justify-center gap-[10px] px-6 py-[14px]">
									{planChangeModal && (
										<Button
											type="button"
											disabled={isLoading}
											className={`
												h-[34px] min-w-[96px] px-7 rounded-[var(--radius-button)] border border-[var(--border)] bg-white text-[var(--modal-btn-text)] text-[11px] font-semibold uppercase tracking-[.04em] transition-colors hover:!bg-[var(--danger)] hover:!text-white hover:!border-[var(--danger)] data-[hover=true]:!bg-[var(--danger)] data-[hover=true]:!text-white data-[hover=true]:!border-[var(--danger)]
												${isLoading ? "pointer-events-none" : "cursor-pointer"}
											`}
											onClick={() => {
												setPurchasePlanModalOpen(false);
												inactivateRef.current?.open(purchaseOptions);
											}}
										>
											Inactivate
										</Button>
									)}
									
									<Button 
										type="button"
										disabled={
											(!planChangeModal && isPromoInValid) ||
											(planChangeModal && isPlanUnChanged) ||
											isLoading
										}
										onClick={() => {
											setIsLoading(true);
											onAcceptPlan(purchaseOptions);
										}}
										className={`
											h-[34px] min-w-[96px] px-7 rounded-[var(--radius-button)] border border-[var(--modal-btn-border)] bg-[var(--modal-btn-bg)] text-[var(--modal-btn-text)] text-[11px] font-semibold uppercase tracking-[.04em] transition-colors hover:!bg-[var(--primary)] hover:!text-white hover:!border-[var(--primary)] data-[hover=true]:!bg-[var(--primary)] data-[hover=true]:!text-white data-[hover=true]:!border-[var(--primary)]
											${(!planChangeModal && isPromoInValid) || (planChangeModal && isPlanUnChanged) || isLoading ? "pointer-events-none !bg-[#f0f0f4] !border-[var(--border)] !text-[#c8ccd4] hover:!bg-[#f0f0f4] hover:!border-[var(--border)] hover:!text-[#c8ccd4]" : "cursor-pointer"}
											${planChangeModal && initialPlan.planType.includes("Annual") && initialPlan.isSSL ? "hidden" : ""}
										`}
									>
										{ isLoading ? <LoaderIcon /> : ""}
										Accept
									</Button>
								</ModalFooter>
							</div>
						</>
					)}
				</ModalContent>
			</AppModal>

			<InactivateModal
				ref={inactivateRef}
				onDeactivateSuccess={handleDeactivate}
			/>
		</>
	);
});

PurchasePlanModal.displayName = "PurchasePlanModal";

export default PurchasePlanModal;
