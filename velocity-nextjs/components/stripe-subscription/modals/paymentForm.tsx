import type {
	Stripe, StripeElements
} from "@stripe/stripe-js";

import {
	useStripe, useElements, PaymentElement
} from "@stripe/react-stripe-js";

import { 
	useEffect, useState
} from "react";
import {
	useAppStore, useAppSelector
} from "@/store/hooks";

import { 
	Button, Divider
} from "@nextui-org/react";

import { IUserConfig } from "@/interfaces/global/IUserConfig";
import { Data as ICheckoutData } from "@/interfaces/components/StripePayments/IProductCheckout";
import { Data as ISubscriptionData } from "@/interfaces/components/StripePayments/IActivateWebsiteSubscription";
import { ICreateSetupIntent } from "@/interfaces/components/StripePayments/ICreateSetupIntent";

import { productTypeEnum } from "@/components/stripe-subscription/render";
import initProductSubscription, { 
	preparePaymentParams, createSetupIntent
} from "@/components/stripe-subscription/services/stripeSubscriptionService";
import stripeConfirmation from "@/components/stripe-subscription/services/stripeConfirmationService";
import LoaderIcon from "@/components/custom/loader/render";
import { pushNotification } from "@/store/slices/NotificationsModule";

export default function PaymentForm({
	checkoutParams,
	checkoutData,
	subscriptionData,
	paymentParams,
	isPaymentModal,
	onPaymentSuccess,
	onSavePaymentMethod,
	onCardError,
	onSubscriptionError
}:{
	checkoutParams: any,
	checkoutData: ICheckoutData,
	subscriptionData: ISubscriptionData,
	paymentParams: any,
	isPaymentModal: boolean,
	onPaymentSuccess: (_data: any) => void,
	onSavePaymentMethod: () => void,
	onCardError: (_data: any) => void,
	onSubscriptionError: () => void
}) {
	const stripe: Stripe | null = useStripe();
	const elements: StripeElements | null = useElements();

	const store = useAppStore();
	const [isLoading, setIsLoading] = useState(false);
	const [isRetryPayment, setIsRetryPayment] = useState(false);
	const [_isNonPaymentSubscription, setIsNonPaymentSubscription] = useState(false);
	const isPaymentMethodAvailable = checkoutData.setupItentClientSecret === undefined;

	const userConfig = useAppSelector(state => state.userConfig) as IUserConfig,
		configData = userConfig?.Data?.config,
		isEnableBrokerWebsite = configData?.enableBrokerWebsite;

	useEffect(() => {
		if (!elements) {
			return;
		}

		if (!subscriptionData) {
			return;
		}

		if (isPaymentMethodAvailable) {
			handlePaymentSetup();
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [stripe, elements]);

	const handlePaymentSetup = async () => {
		if (!elements) {
			return;
		}

		if (isPaymentModal && isPaymentMethodAvailable && !isRetryPayment) {
			subscriptionCallback(subscriptionData, paymentParams);
		}
		else {
			stripeConfirmSetup();
		}
	};

	const stripeConfirmSetup = async () => {
		if (!stripe || !elements) {
			return;
		}

		try {
			const result = await stripe.confirmSetup({
				elements,
				confirmParams: {
					return_url: window.location.href
				},
				redirect: "if_required"
			});

			if (result && result?.setupIntent) {
				const setupClientSecret = result.setupIntent.client_secret;
				await stripeSetupRedirect(stripe, setupClientSecret); // isPaymentModal
			}

			if (result && result?.error) {
				setIsLoading(false);
				store.dispatch(pushNotification({
					title: isPaymentModal ? "Product Payment" : "Update Payment Method",
					message: result.error.message,
					type: "danger"
				}));
			}
		}
		catch (error) {
			console.error(error);
		}
	};

	const stripeSetupRedirect = async (stripe: Stripe | null, setupClientSecret: string | null) => {
		if (!stripe || !elements) {
			return;
		}

		try {
			const clientSecret: any = setupClientSecret !== undefined ? setupClientSecret : setupClientSecret;
			const result = await stripe.retrieveSetupIntent(clientSecret);

			if (result?.setupIntent?.status === "succeeded") {
				const paymentMethod = result.setupIntent.payment_method;

				if (typeof paymentMethod === "string") {
					saveDefaultPaymentMethod(paymentMethod);
				}
			}

			if (result?.error) {
				store.dispatch(pushNotification({
					title: "Update Payment Method",
					message: "Failed to process payment details. Please try another payment method.",
					type: "danger"
				}));
			}

		}
		catch (error) {
			console.log(error);
		}
	};

	const stripeConfirmPayment = async (subscriptionData: ISubscriptionData, paymentParams: any) => {
		if (!stripe || !elements) {
			onSubscriptionError();
			store.dispatch(pushNotification({
				title: "Error",
				message: "No Stripe / Elements Found.",
				type: "danger"
			}));

			return;
		}

		try {
			let result: any; 

			if (!subscriptionData.paymentMethod) {
				if (!elements) {
					return;
				}

				const { error: submitError } = await elements.submit();

				if (submitError) {
					console.error(submitError);
					return;
				}

				result = await stripe.confirmPayment({
					elements,
					confirmParams: {
						return_url: window.location.href
					},
					redirect: "if_required"
				});
			}
			else {
				const clientSecret = subscriptionData.paymentIntentClientSecret;

				result = await stripe.confirmPayment({
					clientSecret,
					confirmParams: {
						return_url: window.location.href
					},
					redirect: "if_required"
				});
			}

			if (result) {
				if (result.paymentIntent && result.paymentIntent.status === "succeeded" && result.paymentIntent.client_secret) {
					const clientSecret = result.paymentIntent.client_secret;

					stripePaymentRedirect(clientSecret, paymentParams);
					setIsRetryPayment(false);
				}

				if (result.error) {
					store.dispatch(pushNotification({
						title: "Payment Error",
						message: result.error.message,
						type: "danger"
					}));
				}

				if (result.error && result.error.type === "card_error") {
					setIsLoading(false);
					setIsRetryPayment(true);
					getSetupIntent();
				}
			}
		}
		catch (error) {
			console.log(error);
		}
	};

	const stripePaymentRedirect = async (paymentClientSecret: string, paymentParams: any) => {
		if (!stripe) {
			return;
		}

		try {
			const result = await stripe.retrievePaymentIntent(paymentClientSecret);

			if (result.error) {
				console.error(result.error.message);
				return;
			}

			if (!result.paymentIntent) {
				console.error("No payment intent returned");
				return;
			}

			const paymentStatus = result.paymentIntent.status === "succeeded" ? "successful-payment" : "cancel-payment";

			stripePaymentConfirmation(paymentParams, paymentStatus);

		}
		catch (error) {
			console.log(error);
		}
	};

	const getSetupIntent = async () => {
		const responseBE: ICreateSetupIntent = await createSetupIntent();

		if (responseBE.Status && responseBE.Data) {
			onCardError(responseBE.Data);
		}
		else {
			store.dispatch(pushNotification({
				title: "Error",
				message: "Please retry.",
				type: "danger"
			}));
		}
	};

	const saveDefaultPaymentMethod = async (paymentMethod: string) => {
		try {
			const requestPayload = {
				paymentMethod: paymentMethod
			};

			const responseBE = await fetch(
				"/api/stripepayments/saveUserDefaultPaymentMethod",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (responseBE.ok) {
				const paymentMethodResponse = await responseBE.json(),
					savedData = paymentMethodResponse?.data;

				if (savedData.Status) {
					if (isPaymentModal) {
						const response = await initProductSubscription(checkoutParams);
						
						if (response.Status) {
							const subscriptionData = response.Data;
							const paymentParams = await preparePaymentParams(checkoutParams, subscriptionData);

							if (paymentParams) {
								subscriptionCallback(subscriptionData, paymentParams);
							}						
						}
						else {
							onSubscriptionError();
							store.dispatch(pushNotification({
								title: "Error",
								message: response.Message || "Failed to create subscription.",
								type: "danger"
							}));
						}
					}
					else {
						setIsLoading(false);
						onSavePaymentMethod();
						store.dispatch(pushNotification({
							title: "Product Payment",
							message: savedData.Message || "Saved Payment Method.",
							type: "success"
						}));
					}					
				}
				else {
					setIsLoading(false);
					store.dispatch(pushNotification({
						title: "Error",
						message: savedData.Message || "Card not saved.",
						type: "danger"
					}));
				}
			}
			else {
				setIsLoading(false);
				store.dispatch(pushNotification({
					title: "Error",
					message: "Please retry.",
					type: "danger"
				}));
			}

		}
		catch (error) {
			console.error(error);
		}

	};

	const subscriptionCallback = (subscriptionData: ISubscriptionData, paymentParams: any) => {
		const productType = checkoutParams.productType,
			isBrokerAgentWebsite = productType === productTypeEnum.BrokerAgentWebsite,
			isNonPaymentSubscription = subscriptionData.paymentIntentClientSecret === null,
			paymentFlowCallback = (subscriptionData: ISubscriptionData) => {
				if (isNonPaymentSubscription) {
					// Here no payment is collected from user
					stripePaymentConfirmation(paymentParams, "successful-payment");
				}
				else {
					stripeConfirmPayment(subscriptionData, paymentParams);
				}
			},
			bundleMonthlySubscription = (subscriptionData: ISubscriptionData, _productName: string) => {
				if (!subscriptionData?.isSingleInvoiceSubscription) {
					paymentFlowCallback(subscriptionData);
				}
				else {
					stripePaymentConfirmation(paymentParams, "successful-payment");
				}
			};
		// isNonPaymentSubscription is used when Promocode has 100% off
		setIsNonPaymentSubscription(isNonPaymentSubscription);

		if (isEnableBrokerWebsite) {
			if (isBrokerAgentWebsite) {
				bundleMonthlySubscription(subscriptionData, "Broker Agent Website");
			}
		}
	};

	const stripePaymentConfirmation = async (paymentParams: any, paymentStatus: string) => {
		const responseBE = await stripeConfirmation(paymentParams, paymentStatus);

		if (responseBE.Status) {
			if (paymentStatus === "successful-payment") {
				onPaymentSuccess("Payment Successful.");
			}

			if (paymentStatus === "cancel-payment") {
				onSubscriptionError();
				store.dispatch(pushNotification({
					title: "Error",
					message: responseBE.Message || "Payment was unsuccessful. You were not charged.",
					type: "danger"
				}));
			}
		}
		else {
			onSubscriptionError();
			store.dispatch(pushNotification({
				title: "Error",
				message: responseBE.Message || "Please retry.",
				type: "danger"
			}));
		} 
	};

	return (
		<form onSubmit={handlePaymentSetup} className="flex flex-col h-full">
			{!isPaymentMethodAvailable && (
				<>
					<div className="bg-[#f8f8f8] px-5 pb-4">
						{isPaymentModal && <Divider className="mt-2 mb-4" />}
						<PaymentElement options={{ layout: "tabs" }} className="mt-4" />
					</div>

					<div className="grid grid-cols-3 items-center rounded rounded-t-none bg-[#ccc] h-11 py-2.5">
						<span className="text-[9px] justify-self-start text-[#6e7073] ml-5">Powered by Stripe</span>
						<Button 
							type="button"
							disabled={!stripe || isLoading}
							className={`
								justify-self-center rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[90px] h-6 text-[10px] font-semibold uppercase tracking-widest
								${isLoading ? "pointer-events-none" : "cursor-pointer"}
							`}
							onClick={() => {
								setIsLoading(true);
								handlePaymentSetup();
							}}
						>
							{ isLoading ? <LoaderIcon /> : ""}
							{ isPaymentModal ? "Purchase" : "Save" }
						</Button>
					</div>
				</>
			)}
		</form>
	);
}
