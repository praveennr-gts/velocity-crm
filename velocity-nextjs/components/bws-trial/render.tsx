"use client";

import React, { 
	useEffect, useState
} from "react";
import { useAppSelector } from "@/store/hooks";
import { TrialInfo } from "@/interfaces/components/MlsIntegration/IGetBWSTrialInfo";

const BWSTrialModule = () => {
	const [trialBanner, setTrialBanner] = useState(false);

	const bwsTrialResponse = useAppSelector(state => state.getBWSTrialData) as TrialInfo,
		endDate = new Date(parseInt(bwsTrialResponse?.TrialEndDate?.replace(/\D/g, ""))),
		options: Intl.DateTimeFormatOptions = {
			month: "long",
			day: "numeric"
		};

	const trialEndDate = endDate?.toLocaleDateString("en-EN", options);
	
	useEffect(() => {
		// User is in-Trial period - Display Banner
		if (!bwsTrialResponse.IsPaymentCompleted) {
			setTrialBanner(true);
		}

		// User has completed Trial period or completed Payment - Hide Banner
		if ((!bwsTrialResponse.IsClientInTrialPeriod && !bwsTrialResponse.IsPaymentCompleted) ||
			bwsTrialResponse.IsPaymentCompleted) {
			setTrialBanner(false);
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [bwsTrialResponse]);

	// TODO: After user purchased BWDS, redux state update is necessary

	return (
		<>
			{trialBanner && (
				<div className="bg-[#000] text-[#ffd471] text-[11px] text-center h-[30px] leading-8">
					Two Week Free Trial Period Expires on {trialEndDate} Click Purchase to Continue Using Velocity
				</div>
			)}
		</>
	);
};

export default BWSTrialModule;
