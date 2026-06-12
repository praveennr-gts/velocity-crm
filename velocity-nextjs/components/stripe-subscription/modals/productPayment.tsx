"use client";

import { Elements } from "@stripe/react-stripe-js";
import { stripePromise } from "@/src/lib/stripe";

import React, {
	useState, useEffect, useMemo, useImperativeHandle, forwardRef
} from "react";

import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button
} from "@nextui-org/react";

import { useAppStore } from "@/store/hooks";
import { pushNotification } from "@/store/slices/NotificationsModule";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCartShopping } from "@fortawesome/free-solid-svg-icons";

import { ICreateSetupIntent } from "@/interfaces/components/StripePayments/ICreateSetupIntent";

import initProductSubscription, { 
	preparePaymentParams, createSetupIntent
} from "@/components/stripe-subscription/services/stripeSubscriptionService";
import stripeConfirmation from "@/components/stripe-subscription/services/stripeConfirmationService";
import PaymentForm from "@/components/stripe-subscription/modals/paymentForm";
import LoaderIcon from "@/components/custom/loader/render";

export type PaymentModalRefHandle = {
	open: (_subscriptionParams: any, _checkoutData: any, _clientScret: string | null, _productName: string) => void;
	openPaymentSetup: () => void;
	close: () => void;
};

type Props =
	| {
		type: "payment";
		onPaymentUpdate: (_data: any) => void;
		onSubscriptionError: () => void;
	}
	| {
		type: "method";
		onPaymentMethodUpdate: () => void;
	};

const PaymentModal = forwardRef<PaymentModalRefHandle, Props>(( props, ref) => {

	const store = useAppStore();
	const [isPaymentLoading, setIsPaymentLoading] = useState(false);
	const [paymentModalOpen, setPaymentModalOpen] = useState(false);
	const [isPaymentModal, setIsPaymentModal] = useState(false);
	const [checkoutParams, setCheckoutParams] = useState<any>("");
	const [checkoutData, setCheckoutData] = useState<any>({});
	const [subscriptionData, setSubscriptionData] = useState<any>({});
	const [clientSecret, setClientSecret] = useState<any>(null);
	const [productName, setProductName] = useState("");
	const [paymentParams, setPaymentParams] = useState<any>({});

	useImperativeHandle(ref, () => {
		return {
			open: (ctParams, data, clientSecret, productName) => {
				setClientSecret(clientSecret);
				setCheckoutParams(ctParams);				
				setCheckoutData(data);
				setProductName(productName);
				setIsPaymentModal(true);
				setIsPaymentLoading(false);
				setPaymentModalOpen(true);
			},
			openPaymentSetup: () => {
				setIsPaymentModal(false);
				getSetupIntent();
			},
			close: () => setPaymentModalOpen(false)
		};
	});

	useEffect(() => {
		setClientSecret(clientSecret);
	}, [clientSecret]);
	
	const appearance = {
		variables: {
			colorPrimary: "#91a1c1",
			colorBackground: "#f9f9f9",
			fontFamily: "'Open Sans', HelveticaNeue, Helvetica, Arial, sans-serif",
			fontSizeBase: "0.75rem",
			colorIconTabSelected: "#000c5b",
			borderRadius: "3px",
			gridRowSpacing: "15px"
		},
		rules: {
			".Tab": {
				backgroundColor: "#ffffff",
				border: "1px solid #d7d7d7",
				boxShadow: "none"
			},
			".Tab--selected": {
				borderColor: "#91a1c1",
				boxShadow: "none",
				color: "#000c5b"
			},
			".Input": {
				backgroundColor: "#ffffff",
				boxShadow: "none"
			},
			".Label": {
				marginBottom: "15px"
			}
		}
	};

	const options = useMemo(() => {
		return {
			clientSecret,
			appearance			
		};
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [clientSecret]);

	const getSetupIntent = async () => {
		const responseBE: ICreateSetupIntent = await createSetupIntent();

		if (responseBE.Status && responseBE.Data) {
			handleSetupIntent(responseBE.Data);
			setPaymentModalOpen(true);
		}
		else {
			setPaymentModalOpen(false);
			store.dispatch(pushNotification({
				title: "Error",
				message: "Please retry.",
				type: "danger"
			}));
		}
	};

	const handlePaymentSuccess = (data: any) => {
		if (props.type === "payment") {
			props.onPaymentUpdate(data);
		}
	};

	const handleSubscriptionError = () => {
		if (props.type === "payment") {
			props.onSubscriptionError();
		}
	};

	const handlePaymentMethod = () => {
		if (props.type === "method") {
			props.onPaymentMethodUpdate();
		}
	};

	const handleSetupIntent = (data: any) => {
		setCheckoutData((prev: any) => {
			return {
				...prev,
				setupItentClientSecret: data.setupItentClientSecret
			};
		});
		setClientSecret(data.setupItentClientSecret);
	};

	const handlePayment = async () => {
		setIsPaymentLoading(true);

		const responseBE = await initProductSubscription(checkoutParams);

		if (responseBE.Status) {
			const subscriptionData = responseBE?.Data;
			const paymentParams = await preparePaymentParams(checkoutParams, subscriptionData);

			setPaymentParams(paymentParams);

			if (!subscriptionData.isSingleInvoiceSubscription) {
				setSubscriptionData(subscriptionData);

				const clientSecret = subscriptionData.paymentIntentClientSecret || subscriptionData.setupItentClientSecret;
				setClientSecret(clientSecret);
			}
			else {
				const responseBE = await stripeConfirmation(paymentParams, "successful-payment");

				if (responseBE.Status) {
					handlePaymentSuccess("Payment Successful.");
				}
				else {
					handleSubscriptionError();
					store.dispatch(pushNotification({
						title: "Error",
						message: responseBE.Message || "Please retry.",
						type: "danger"
					}));
				}
			}
		}
		else {
			handleSubscriptionError();
			store.dispatch(pushNotification({
				title: "Error",
				message: responseBE.Message || "Please retry.",
				type: "danger"
			}));
		}
	};

	return (
		<>
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={paymentModalOpen}
				onOpenChange={setPaymentModalOpen}
				className="absolute top-0 rounded w-[400px] max-w-[400px] p-0 bg-[#F8F8F8]"
				classNames={{
					closeButton: "text-[#6e7073] font-bold text-[16px] hover:bg-transparent hover:text-[#6e7073]"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<ModalHeader className="flex items-center justify-between rounded rounded-b-none bg-[#eee] text-sm font-bold h-11 px-[10px] py-[13px]">
								<div className="text-[#6e7073] uppercase flex items-center gap-1">
									<FontAwesomeIcon icon={faCartShopping} fontSize={18} style={{color: "#6e7073"}} /> 
									{isPaymentModal ? "Product Payment" : "Update Payment Method"}
								</div>
							</ModalHeader>
					
							<ModalBody className="p-0 flex-1 gap-0">
								{isPaymentModal && (
									<div className="bg-[#f8f8f8] px-5 py-4 pb-0">
										<div className="flex items-center justify-between">
											<div className="text-[#91a1c1] text-[11px] font-bold mb-2 uppercase">
												{productName}
											</div>
											<div className="text-[#91a1c1] text-[11px] font-bold mb-2">
												Total: ${checkoutData?.total}
											</div>
										</div>
										{ checkoutData?.displayItems?.map((data: any) => (
											<div className="text-[11px] text-[#6e7073] mb-2" key={data?.Key}>
												{data?.Key}: ${data?.Value}
											</div>
										))}
									</div>
								)}

								{ clientSecret && (
									<Elements
										stripe={stripePromise}
										options={options}
										key={clientSecret}
									>
										<PaymentForm 
											checkoutParams={checkoutParams}
											checkoutData={checkoutData}
											subscriptionData={subscriptionData}
											paymentParams={paymentParams}
											isPaymentModal={isPaymentModal}
											onPaymentSuccess={handlePaymentSuccess}
											onSavePaymentMethod={handlePaymentMethod}
											onCardError={handleSetupIntent}
											onSubscriptionError={handleSubscriptionError}
										/>
									</Elements>
								)}

							</ModalBody>

							{ checkoutData.setupItentClientSecret === undefined && (
								<ModalFooter className="grid grid-cols-3 items-center rounded rounded-t-none bg-[#ccc] h-11 py-2.5">
									<span className="text-[9px] justify-self-start text-[#6e7073]">Powered by Stripe</span>
									<Button 
										type="button"
										disabled={isPaymentLoading}
										className={`
											justify-self-center rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[90px] h-6 text-[10px] font-semibold uppercase tracking-widest
											${isPaymentLoading ? "pointer-events-none" : "cursor-pointer"}
										`}
										onClick={handlePayment}
									>
										{ isPaymentLoading ? <LoaderIcon /> : "" }
										Purchase
									</Button>
								</ModalFooter>
							)}
						</>
					)}
				</ModalContent>
			</Modal>
		</>
	);
});

PaymentModal.displayName = "PaymentModal";

export default PaymentModal;
