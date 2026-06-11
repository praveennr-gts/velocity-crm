import { 
	ListingsData, Agent, Tiles
} from "../types/defaultdata";

export const defaultDataGetter = {
	listingsCarousel: (selectedTab: number, itemsCount: number, collection: number) => {
		if ("undefined" === typeof selectedTab) {
			selectedTab = 1;
		}
		if ("undefined" === typeof itemsCount) {
			itemsCount = 4;
		}
		const data: ListingsData = {
			tabs: [],
			result: {
				selectedTab: selectedTab,
				listings: []
			}
		};
		let pics = [];
		switch (collection) {
			case 2:
				pics = [
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection2/5.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection2/6.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection2/7.jpg"
				];
				break;
			case 3:
				pics = [
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection3/4.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection3/5.jpg"
				];
				break;
			case 4:
				pics = [
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection4/4.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection4/10.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection4/5.jpg"
				];
				break;
			case 5:
				pics = [
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/image9.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/image10.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/image11.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/image12.jpg"
				];
				break;
			default:
				pics = [
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/7.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/8.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/9.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/10.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/18.jpg"
				];
				break;
		}

		for (let i = 0; i < itemsCount; i++) {
			const img = pics.length - 1 >= itemsCount ? pics[i] : pics[i % pics.length];
			data.result.listings.push({
				image: img,
				name: "NEIGHBORHOOD OR CITY",
				address: "123 Street Address",
				price: "$0,000,000",
				bedrooms: "0",
				bathrooms: "0",
				sqft: "0,000",
				status: "Status",
				city: "City",
				state: "State",
				zip: "Zip",
				link: "javascript: void()",
				uuid: "e4b3b3b0-0b3b-4b3b-8b3b-3b3b3b3b3b3" + i
			});
		}
		return data;
	},

	agentsCarousel: (itemsCount: number, collection: number) => {
		if ("undefined" === typeof itemsCount) {
			itemsCount = 6;
		}
		const data: { agents: Agent[] } = {
			agents: []
		};
		let agentNames = [ ];
		let pics = [];
		switch (collection) {
			case 2:
				pics = [
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection2/14.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection2/10.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection2/11.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection2/12.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection2/13.jpg"
				];
				agentNames = [ "Usha Oliver", "Usha Oliver", "Usha Oliver", "Usha Oliver", "Usha Oliver" ];
				break;
			case 3:
				pics = [
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection3/8.jpg"
				];
				agentNames = [ "Richard Kann" ];
				break;
			case 4:
				pics = [
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection4/6.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection4/7.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection4/8.jpg"
				];
				agentNames = [ "Beatriz Brito", "Beatriz Brito", "Beatriz Brito" ];
				break;
			case 5:
				pics = [
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/professional portrait real estate agent.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/Frame 4.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/professional portrait real estate agent (1).jpg"
				];
				agentNames = [ "Jane Doe", "Richard Kann", "John Doe" ];
				break;
			default:
				pics = [
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/11.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/12.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/13.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/14.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/15.jpg",
					"https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/16.jpg"
				];
				agentNames = [ "Usha Oliver", "Usha Oliver", "Usha Oliver", "Usha Oliver", "Usha Oliver", "Usha Oliver" ];
				break;
		}

		for (let i = 0; i < itemsCount; i++) {
			const img = pics.length - 1 >= itemsCount ? pics[i] : pics[i % pics.length];
			const agentName = agentNames.length - 1 >= itemsCount ? agentNames[i] : agentNames[i % agentNames.length];
			data.agents.push({
				image: img,
				name: agentName,
				phone: "000-000-0000",
				email: "Email",
				position: "Real Estate Agent",
				link: "/agents/usa",
				officeName: "Affinity Realty",
				officeAddress: "123 Main St",
				officeCity: "New York",
				officeState: "NY",
				officeZip: "10001",
				description: "Marty Smith, a top-performing real estate agent with over 20 years of experience in the industry, has built an unparalleled reputation for his client-centric approach, innovative marketing strategies, and exceptional negotiation skills. As a true expert in residential and commercial properties, Mark has successfully navigated countless buyers and sellers through their real estate journeys, earning a well-deserved spot among the elite in the industry."
			});
		}
		return data;
	},

	tiles: async (data: any, collection: number) => {
		let pics = [];
		switch (collection) {
			case 2:
				pics = [
					{
						Title: "BUYERS",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection2/1.jpg"
					},
					{
						Title: "SELLERS",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection2/2.jpg"
					},
					{
						Title: "BUYERS",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection2/3.jpg"
					},
					{
						Title: "SELLERS",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection2/4.jpg"
					}
				];
				break;
			case 3:
				pics = [
					{
						Title: "LANDLORDS",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection3/7.jpg"
					},
					{
						Title: "RENTERS",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection3/2.jpg"
					},
					{
						Title: "BUYERS",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection3/3.jpg"
					}
				];
				break;
			case 4:
				pics = [
					{
						Title: "LANDLORDS",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection4/2.jpg"
					},
					{
						Title: "RENTERS",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection4/2.jpg"
					},
					{
						Title: "BUYERS",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection4/3.jpg"
					}
				];
				break;
			case 5:
				pics = [
					{
						Title: "SEARCH SALES",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/image1.jpg"
					},
					{
						Title: "OUR EXCLUSIVES",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/image2.jpg"
					},
					{
						Title: "OUT AGENTS",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/image3.jpg"
					},
					{
						Title: "SEARCH RENTALS",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/image4.jpg"
					},

					{
						Title: "NEW LISTINGS",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/image6.jpg"
					},
					{
						Title: "PRICE REDUCED",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/image7.jpg"
					},
					{
						Title: "IN CONTRACT",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/image5.jpg"
					},
					{
						Title: "OPEN HOUSES",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection5/image8.jpg"
					}
				];
				break;
			default:
				pics = [
					{
						Title: "SEARCH SALES",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/19.jpg"
					},
					{
						Title: "OUR EXCLUSIVES",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/2.jpg"
					},
					{
						Title: "SEARCH RENTALS",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/3.jpg"
					},
					{
						Title: "PRICE REDUCED",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/4.jpg"
					},
					{
						Title: "OPEN HOUSES",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/5.jpg"
					},
					{
						Title: "NEWLY LISTED",
						Image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/6.jpg"
					}
				];
				break;
		}

		const perRowItems = await getTilesItemsPerRowBasedOnModuleLayout(data.props.properties.layout);

		let objectLength = perRowItems;
		if (data.props.styles.rows && data.props.styles.rows > 1) {
			objectLength = perRowItems * data.props.styles.rows;
		}

		const newObject: Tiles[] = [];

		let rowIndex = 0;
		for (let i = 0; i < objectLength; i++) {
			const img = pics.length - 1 >= objectLength ? pics[i].Image : pics[i % pics.length].Image;
			const title = pics.length - 1 >= objectLength ? pics[i].Title : pics[i % pics.length].Title;
			if ("undefined" === typeof newObject[rowIndex]) {
				newObject[rowIndex] = { row: [] };
			}
			newObject[rowIndex].row.push({
				title: title,
				image: img,
				link: "#",
				uuid: "132333555656"
			});
			if ((i + 1) % perRowItems === 0) {
				rowIndex++;
			}
		}
		return newObject;
	},

	aboutUs: (collection: number) => {
		const text = "Our company is dedicated to guiding you through every step of your real estate journey. Since our founding, we have been committed to providing exceptional service in our area, helping clients buy, sell, and lease properties with confidence. Our team of experienced professionals combines deep local market knowledge with a personalized approach, ensuring that each client's unique needs and goals are met with the highest level of care and expertise.\r\n<br/><br/>\r\nOur mission is to make your real estate experience as smooth and successful as possible. We pride ourselves on building lasting relationships based on trust, integrity, and transparency. Whether you are a first-time buyer, seasoned investor, or looking to sell your property, we are here to offer insightful advice and support throughout the entire process. Discover how our dedicated team can turn your real estate dreams into reality by exploring our website or contacting us today.";

		switch (collection) {
			case 2:
				return {
					image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection" + collection + "/8.jpg",
					title: "About Us",
					content: text
				};
			case 3:
				return {
					image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection" + collection + "/6.jpg",
					title: "About Us",
					content: text
				};
			case 4:
				return {
					image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection" + collection + "/9.jpg",
					title: "About Us",
					content: text
				};
			case 5:
				return {
					image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection" + collection + "/Widget About.jpg",
					title: "About Us",
					content: text
				};
			default:
				return {
					image: "https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/collections/collection1/17.jpg",
					title: "About Us",
					content: text
				};
		}
	}
};

export const getTilesItemsPerRowBasedOnModuleLayout = async (layout: string) => {
	let perRowItems = 4;
	if (layout === "checkerboard" || layout === "circles" || layout === "portrait") {
		perRowItems = 3;
	}
	else if (layout === "landscape") {
		perRowItems = 2;
	}
	return perRowItems;
};
