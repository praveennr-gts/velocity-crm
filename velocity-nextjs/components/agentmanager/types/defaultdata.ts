type Listings = {
	image: string;
	name: string;
	address: string;
	price: string;
	bedrooms: string;
	bathrooms: string;
	sqft: string;
	status: string;
	city: string;
	state: string;
	zip: string;
	link: string;
	uuid: string;
};

type tabsData = {
	title: string;
	SEOChannel: string;
};

type TilesRowItem = {
	title: string;
	image: string;
	link: string;
	uuid: string;
};

export type ListingsData = {
	tabs: tabsData[],
	result: {
		selectedTab: number;
		listings: Listings[]
	}
};

export type Agent = {
	image: string;
	name: string;
	phone: string;
	email: string;
	position: string;
	link: string;
	officeName: string;
	officeAddress: string;
	officeCity: string;
	officeState: string;
	officeZip: string;
	description: string;
};

export type Tiles = {
	row: TilesRowItem[];
};
