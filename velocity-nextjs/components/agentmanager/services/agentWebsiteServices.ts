export const getNavigation = async () => {
	const requestPayload = {};

	try {
		const response = await fetch(
			"/api/agentwebsite/getNavigation",
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json"
				},
				body: JSON.stringify(requestPayload)
			});

		if (response.ok) {
			const navigationResponse = await response.json(),
				navigationData = navigationResponse.data;
			return navigationData;
		}
		else {
			const pages = [
				{
					Text: "Item 1",
					URL: "#",
					Title: "",
					RequiresAuthenticatedUser: false,
					UseNoFollowRel: false,
					Target: null,
					HideOn: null,
					Order: 0,
					SubNavigations: [ ]
				},
				{
					Text: "Item 2",
					URL: "#",
					Title: "",
					RequiresAuthenticatedUser: false,
					UseNoFollowRel: false,
					Target: null,
					HideOn: null,
					Order: 1,
					SubNavigations: [ ]
				},
				{
					Text: "Item 3",
					URL: "#",
					Title: "",
					RequiresAuthenticatedUser: false,
					UseNoFollowRel: false,
					Target: null,
					HideOn: null,
					Order: 2,
					SubNavigations: [ ]
				},
				{
					Text: "Item 4",
					URL: "#",
					Title: "",
					RequiresAuthenticatedUser: false,
					UseNoFollowRel: false,
					Target: null,
					HideOn: null,
					Order: 3,
					SubNavigations: [ ]
				}
			];

			return pages;
		}
	}
	catch (error) {
		console.error("Error getting navigation data:", error);
		return false;
	}
};

export const getMediaCarouselSlides = async () => {
	const requestPayload = {};

	try {
		const response = await fetch(
			"/api/agentwebsite/getMediaCarouselSlides",
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json"
				},
				body: JSON.stringify(requestPayload)
			});

		if (response.ok) {
			const slidesResponse = await response.json(),
				slidesData = slidesResponse.data;
			return slidesData;
		}
		else {
			console.error("Failed to get slides");
			return false;
		}
	}
	catch (error) {
		console.error("Error getting slides data:", error);
		return false;
	}
};
