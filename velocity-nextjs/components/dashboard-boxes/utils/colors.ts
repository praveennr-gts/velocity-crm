/**
 * getBorderColor
 * @description Returns the border color based on the type
 * @param type "agent-profile" | "agent-website" | "property-website" | "velocity-crm"
 * @returns string
 */
export const getBorderColor = (type: "agent-profile" | "agent-website" | "property-website" | "velocity-crm") => {
	switch (type) {
		case "agent-profile":
			return "border-b-orange-400";

		case "agent-website":
			return "border-b-blue-500";

		case "property-website":
			return "border-b-green-600";

		case "velocity-crm":
			return "border-b-red-600";

		default:
			return "border-b-default-400";
	}
};

/**
 * getCheckMarkColor
 * @description Returns the text color based on the type
 * @param type "agent-profile" | "agent-website" | "property-website" | "velocity-crm"
 * @returns string
 */
export const getCheckMarkColor = (type: "agent-profile" | "agent-website" | "property-website" | "velocity-crm") => {
	switch (type) {
		case "agent-profile":
			return "text-orange-400";

		case "agent-website":
			return "text-blue-500";

		case "property-website":
			return "text-green-600";

		case "velocity-crm":
			return "text-red-600";

		default:
			return "text-default-400";
	}
};

export const getButtonBgColor = (type: "agent-profile" | "agent-website" | "property-website" | "velocity-crm") => {
	switch (type) {
		case "agent-profile":
			return "bg-orange-400";

		case "agent-website":
			return "bg-blue-500";

		case "property-website":
			return "bg-green-600";

		case "velocity-crm":
			return "bg-red-600";

		default:
			return "bg-default-400";
	}
};

