import { Data as ISubscriptionData } from "@/interfaces/components/StripePayments/IActivateWebsiteSubscription";
import { productTypeEnum } from "@/components/stripe-subscription/render";

export default async function initProductSubscription(subscriptionParams: any) {
	const productType = subscriptionParams.productType;

	let response;

	switch (productType) {
		case productTypeEnum.BrokerAgentWebsite:
			response = await activateAgWSubscription(subscriptionParams);
			break;
		default:
			break;
	}
	return response;
}

const activateAgWSubscription = async (subscriptionParams: any) => {
	try {
		const response = await fetch(
			"/api/stripepayments/activateAgentWebsiteSubscription",
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json"
				},
				body: JSON.stringify(subscriptionParams)
			});

		if (response.ok) {
			const subscriptionResponse = await response.json(),
				subscriptionData = subscriptionResponse.data;
			return subscriptionData;
		}
		else {
			console.error("Failed to get agent website subscription data");
			return false;
		}
	}
	catch (error) {
		console.error("Error getting agent website subscription data:", error);
		return false;
	}
};

export const preparePaymentParams = async (checkoutParams: any, subscriptionData: ISubscriptionData) => {
	let requestPayload = {};

	if (checkoutParams.productType === 4) {
		requestPayload = {
			subscriptionId: subscriptionData.subscriptionId,
			subscriptionPlanType: checkoutParams.subscriptionPlanType,
			addSSLCertificate: checkoutParams.addSSLCertificate,
			idAgent: checkoutParams.idAgent
		};				
	}

	return requestPayload;
};

export const createSetupIntent = async () => {
	try {
		const requestPayload = {};

		const responseBE = await fetch(
			"/api/stripepayments/createSetupIntent",
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json"
				},
				body: JSON.stringify(requestPayload)
			});

		if (responseBE.ok) {
			const createIntentResponse = await responseBE.json(),
				setupIntentData = createIntentResponse?.data;

			return setupIntentData;
		}
		else {
			return false;
		}

	}
	catch (error) {
		console.error(error);
	}
};
