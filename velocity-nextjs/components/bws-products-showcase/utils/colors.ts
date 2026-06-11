export const getTitleBgColor = (type: "brokerage-website" | "agent-website" | "property-website" | "velocity-crm") => {
	switch (type) {
		case "brokerage-website":
			return "bg-[#557cbe]";

		case "agent-website":
			return "bg-[#7a6ab7]";

		case "property-website":
			return "bg-[#6ab785]";

		case "velocity-crm":
			return "bg-[#dd7479]";

		default:
			return "bg-default-400";
	}
};

export const getProductBgImage = (type: "brokerage-website" | "agent-website" | "property-website" | "velocity-crm") => {
	switch (type) {
		case "brokerage-website":
			return "https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/common/crm-images/Dashboard-BWS.png";

		case "agent-website":
			return "https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/common/crm-images/Dashboard-AWS.png";

		case "property-website":
			return "https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/common/crm-images/Dashboard-PWS.png";

		case "velocity-crm":
			return "https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/common/crm-images/Dashboard-CRM.png";

		default:
			return "bg-default-400";
	}
};

export const getButtonColor = (type: "brokerage-website" | "agent-website" | "property-website" | "velocity-crm") => {
	switch (type) {
		case "brokerage-website":
			return "border-[#557cbe] hover:bg-[#557cbe] text-[#557cbe]";

		case "agent-website":
			return "border-[#7a6ab7] hover:bg-[#7a6ab7] text-[#7a6ab7]";

		case "property-website":
			return "border-[#6ab785] hover:bg-[#6ab785] text-[#6ab785]";

		case "velocity-crm":
			return "border-[#dd7479] hover:bg-[#dd7479] text-[#dd7479]";

		default:
			return "border-default-400";
	}
};

export const getBorderColor = (type: "brokerage-website" | "agent-website" | "property-website" | "velocity-crm") => {
	switch (type) {
		case "brokerage-website":
			return "border-[#557cbe]";

		case "agent-website":
			return "border-[#7a6ab7]";

		case "property-website":
			return "border-[#6ab785]";

		case "velocity-crm":
			return "border-[#dd7479]";

		default:
			return "border-default-400";
	}
};
