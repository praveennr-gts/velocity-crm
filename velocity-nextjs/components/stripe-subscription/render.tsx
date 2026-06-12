"use client";

import { useRef } from "react";
import { useAppStore } from "@/store/hooks";
import { pushNotification } from "@/store/slices/NotificationsModule";
import PurchasePlanModal, { PurchasePlanModalRefHandle } from "@/components/stripe-subscription/modals/purchasePlan";
import PaymentModal, { PaymentModalRefHandle } from "@/components/stripe-subscription/modals/productPayment";

export const productTypeEnum = {
	PropertyWebsite: 1,
	AgentWebsite: 2,
	BrokerWebsite: 3,
	BrokerAgentWebsite: 4
};

export const usePurchasePlanModal = () => {
	const purchasePlanModalRef = useRef<PurchasePlanModalRefHandle>(null);

	const openPurchasePlanModal = (defaultParams: any, isChangePlan: boolean) => {
		purchasePlanModalRef.current?.open(defaultParams, isChangePlan);
	};

	return {
		purchasePlanModalRef,
		openPurchasePlanModal
	};
};

export default function StripeSubscriptionRender ({
	purchasePlanModalRef, 
	onPostPayment,
	onInValidSubscription
}: any) {

	const store = useAppStore();
	const paymentModalRef = useRef<PaymentModalRefHandle>(null);

	const prepareCheckoutParams = (purchaseOptions: any) => {
		let requestPayload = {};

		if (purchaseOptions.productName === "Broker Agent Website") {
			requestPayload = {
				subscriptionPlanType: purchaseOptions.planType.includes("Annual") ? 2 : 1,
				productType: 4,
				addSSLCertificate: purchaseOptions.isSSL,
				promocode: purchaseOptions.promoCode,				
				idAgent: purchaseOptions.idAgent
			};	
		}

		return requestPayload;
	};

	const handleAcceptPlan = async (purchaseOptions: any) => {
		const checkoutParams = prepareCheckoutParams(purchaseOptions);

		try {
			const response = await fetch(
				"/api/stripepayments/productCheckout",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(checkoutParams)
				});

			if (response.ok) {
				const responseBE = await response.json(),
					checkoutResponse = responseBE?.data;

				if (checkoutResponse.Status) {
					const checkoutData = checkoutResponse.Data;

					if (checkoutData.setupItentClientSecret) {
						purchasePlanModalRef.current?.close();
						paymentModalRef.current?.open(checkoutParams, checkoutData, checkoutData.setupItentClientSecret, purchaseOptions.productName);
					}
					else {
						purchasePlanModalRef.current?.close();
						paymentModalRef.current?.open(checkoutParams, checkoutData, null, purchaseOptions.productName);
					}
				}
				else {
					purchasePlanModalRef.current?.fallback();
					store.dispatch(pushNotification({
						title: "Error",
						message: checkoutResponse.Message || "Failed to get checkout data.",
						type: "danger"
					}));
				}
			}
			else {
				purchasePlanModalRef.current?.close();
				store.dispatch(pushNotification({
					title: "Error",
					message: "Failed to get checkout data.",
					type: "danger"
				}));

				return false;
			}
		}
		catch (error) {
			purchasePlanModalRef.current?.close();
			store.dispatch(pushNotification({
				title: "Error",
				message: "Error getting checkout data.",
				type: "danger"
			}));

			return false;
		}		
	};

	const handlePaymentUpdate = (data: any) => {
		paymentModalRef.current?.close();
		onPostPayment(data);
	};

	const handleInvalidSubscription = () => {
		paymentModalRef.current?.close();
		onInValidSubscription();
	};

	return (
		<>
			<PurchasePlanModal
				ref={purchasePlanModalRef}
				onAcceptPlan={handleAcceptPlan}
				onPostDeactivate={handlePaymentUpdate}
			/>

			<PaymentModal
				ref={paymentModalRef}
				type="payment"
				onPaymentUpdate={handlePaymentUpdate}
				onSubscriptionError={handleInvalidSubscription}
			/>
		</>
	);
}
