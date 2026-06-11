export default async function stripeConfirmation(confirmationParams: any, paymentStatus: string) {
    
	let response;

	const cancelParams = {
		subscriptionId: confirmationParams.subscriptionId
	};

	switch (paymentStatus) {
		case "successful-payment":
			response = await getStripeConfirmation(confirmationParams);
			break;
		case "cancel-payment":
			response = await getStripeConfirmation(cancelParams);
			break;
		default:
			break;
	}

	return response;
}

const getStripeConfirmation = async (confirmationParams: any) => {
	// Don't send addSSLCertificate, if annual plan is choosen
	if (confirmationParams.subscriptionPlanType === 2) {
		delete confirmationParams.addSSLCertificate;
	}

	try {
		const response = await fetch(
			"/api/stripepayments/getPaymentStatus",
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json"
				},
				body: JSON.stringify(confirmationParams)
			});

		if (response.ok) {
			const paymentConfirmResponse = await response.json(),
				confirmationData = paymentConfirmResponse.data;
			return confirmationData;
		}
		else {
			console.error("Failed to get payment status data");
			return false;
		}
	}
	catch (error) {
		console.error("Error getting payment status data:", error);
		return false;
	}
};
