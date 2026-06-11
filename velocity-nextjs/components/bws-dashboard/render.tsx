"use client";

import {
	useEffect, useState
} from "react";
import {
	useAppSelector 
} from "@/store/hooks";

import { IconProp } from "@fortawesome/fontawesome-svg-core";
import {
	faBriefcase, faBuilding, faHome, faUser
} from "@fortawesome/free-solid-svg-icons";

import { Data as IUserData } from "@/interfaces/global/IUserDetail";

import ActivitySummary from "../activity-summary/render";
import ProductShowcase from "../bws-products-showcase/render";
import WebsiteLeads from "../website-leads/render";
import LeadSummary from "../lead-summary/render";

const BWSDashboard = (
	props: {
		isHelpModal: boolean;
	}
) => {

	const {
		isHelpModal
	} = props;

	const [dashboardSummaryData, setDashboardSummaryData] = useState<any|null>([]);

	useEffect(() => {
		getDashboardSummaryData();
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const userDetail = useAppSelector(state => state.userDetail) as IUserData,
		idWebsite = userDetail?.user?.IdWebsite;

	/* Activity Summary Starts */
	const getDashboardSummaryData = async () => {
		const response = await fetch(
			"/api/dashboard/getBrokerDashboardSummary",
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json"
				},
				body: JSON.stringify({
					idWebsite: idWebsite
				})
			}
		);

		if (response.ok) {
			const responseBE = await response.json(),
				dashboardSummary = responseBE?.data;

			prepareSummaryData(dashboardSummary);
		}
	};

	const prepareSummaryData = (data: any) => {
		const summaryData: Array<{
			activityIcon: IconProp;
			bgColor: string;
			title: string;
			count: string;
		}> = [
			{
				activityIcon: faHome,
				bgColor:"bg-[#c97a6d]",
				title: "Sales Listings",
				count: data?.TotalSalesListings || 0
			},
			{
				activityIcon: faBuilding,
				bgColor:"bg-[#6ab785]",
				title: "Rental Listings",
				count: data?.TotalRentalListings || 0
			},
			{
				activityIcon: faHome,
				bgColor:"bg-[#ef985b]",
				title: "Exclusive Sales",
				count: data?.TotalExclusiveSalesListings || 0
			},
			{
				activityIcon: faBuilding,
				bgColor:"bg-[#547dbf]",
				title: "Exclusive Rentals",
				count: data?.TotalExclusiveRentalsListings || 0
			},
			{
				activityIcon: faUser,
				bgColor:"bg-[#f6c96a]",
				title: "Active Agents",
				count: data?.TotalActiveAgents || 0
			},
			{
				activityIcon: faBriefcase,
				bgColor:"bg-[#7a6ab7]",
				title: "Active Offices",
				count: data?.TotalActiveOffices || 0
			}
		];

		setDashboardSummaryData(summaryData);
	};
	/* Ends */

	return (
		<>
			<ProductShowcase
				isHelpModal={isHelpModal}
			/>

			{ dashboardSummaryData && (
				<div className="px-4 my-5">
					<ActivitySummary 
						data={dashboardSummaryData}
					/>
				</div>
			)}

			<div className="px-4 my-5">
				<WebsiteLeads />
			</div>

			<div className="px-4 my-5">
				<LeadSummary />
			</div>
		</>
	);
};

export default BWSDashboard;
