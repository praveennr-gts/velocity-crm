"use client";

import { useAppSelector } from "@/store/hooks";

import { Data as IUserDetail } from "@/interfaces/global/IUserDetail";
import {
	IGetAllActiveSubscriptions, TotalCountByProductType
} from "@/interfaces/components/StripePayments/IGetAllActiveSubscriptions";

import Container from "./templates/container";
import Title from "./templates/title";
import Description from "./templates/description";
import ButtonRender from "./templates/button";

const ProductShowcase = (
	props: {
		isHelpModal: boolean;
	}
) => {

	const {
		isHelpModal
	} = props;

	let propertyWebsiteTotalCount = "Get Started";
	const userDetail = useAppSelector(state => state.userDetail) as IUserDetail,
		isBWDSPageVisited = userDetail?.user?.IsBrokerWebsiteVisited;

	const subscriptionData = useAppSelector(state => state.activeSubscription) as IGetAllActiveSubscriptions,
		productType: TotalCountByProductType[] = subscriptionData?.Data?.TotalCountByProductType ?? [];

	const propertyWebsite = productType.find(
		item => item.ProductType === "Property Website"
	);

	if (propertyWebsite?.TotalCount && propertyWebsite.TotalCount !== "0") {
		propertyWebsiteTotalCount = propertyWebsite.TotalCount + " Active";
	}

	const data: Array<{
		title: string;
		type: "brokerage-website" | "agent-website" | "property-website" | "velocity-crm";
		description: string;
		button: string;
	}> = [
		{
			title: "Brokerage Website",
			type: "brokerage-website",
			description: "The Website Wizard will guide you through a 5 step process to easily create and design your new website.",
			button: isBWDSPageVisited ? "In Progress" : "Get Started"
		},
		{
			title: "Agent Websites",
			type: "agent-website",
			description: "Instantly create websites for agents and choose to give them access to powerful Website Design Studio tools.",
			button: "Coming Soon"
		},
		{
			title: "Property Websites",
			type: "property-website",
			description: "Instantly create beautiful Property Websites for your exclusive listings following a simple 3 step process.",
			button: propertyWebsiteTotalCount
		},
		{
			title: "Velocity CRM",
			type: "velocity-crm",
			description: "Instantly activate powerful CRM & Marketing tools for agents to grow their business and increase revenue.",
			button: "Coming Soon"
		}
	];

	return (
		<>
			<section className="flex flex-col lg:flex-row items-center lg:items-start justify-between ">
				{
					data?.map((item, index) => (
						<Container key={index} 
							type={item.type}
							isHelpModal={isHelpModal}
						>
							<Title 
								title={item.title}
								type={item.type}
							/>
							<Description
								description={item.description}
								isHelpModal={isHelpModal}
							/>
							<ButtonRender text={item.button} type={item.type} />
						</Container>
					))
				}
			</section>
		</>
	);
};

export default ProductShowcase;
