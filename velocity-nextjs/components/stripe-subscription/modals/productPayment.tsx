"use client";

import { Elements } from "@stripe/react-stripe-js";
import { stripePromise } from "@/src/lib/stripe";

import React, {
	useState, useEffect, useMemo, useImperativeHandle, forwardRef
} from "react";

import {
	ModalContent, ModalBody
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
import {
	AppModal, ModalHeaderBar, ModalSaveFooter
} from "@/components/ui/modal";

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
			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={paymentModalOpen}
				onOpenChange={setPaymentModalOpen}
				baseClassName="w-[400px] max-w-[400px]"
			>
				<ModalContent>
					{() => (
						<>
							<ModalHeaderBar
								icon={<FontAwesomeIcon icon={faCartShopping} />}
								title={isPaymentModal ? "Product Payment" : "Update Payment Method"}
								onClose={() => setPaymentModalOpen(false)}
								tone="default"
							/>

							<ModalBody className="bg-[var(--modal-body)] px-0 py-0 min-h-0 flex-1 overflow-y-auto gap-0">
								{isPaymentModal && (
									<div className="bg-[var(--modal-body)] px-5 py-4 pb-0">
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
								<ModalSaveFooter
									onSave={handlePayment}
									isDisabled={isPaymentLoading}
									label="Purchase"
								/>
							)}
						</>
					)}
				</ModalContent>
			</AppModal>
		</>
	);
});

PaymentModal.displayName = "PaymentModal";

export default PaymentModal;
