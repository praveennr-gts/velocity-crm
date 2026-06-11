import {
	Button,
	Link
} from "@nextui-org/react";

import {
	PlusIcon
} from "@heroicons/react/24/outline";

import QuickSearch from "./quicksearch";

import { useAppSelector } from "@/store/hooks";

import {
	IListingsData 
} from "@/interfaces/components/IEnterListingsByStatus";

import {
	IMyListingsData
} from "@/interfaces/components/IMyListings";

const TableActions = (
	props: {
		ListingType: String,
    }
) => {
	const {
		ListingType
	} = props;

	const InActiveListings = useAppSelector(state => state.inactivelistings) as IListingsData;

	const ActiveListings = useAppSelector(state => state.activelistings) as IMyListingsData;

	const getTitleSection = () => {
		const InActiveListingsTitle = InActiveListings?.totalListingCount + " Inactive Listings";
		const ActiveListingsTitle = ActiveListings?.totalListingCount + " Active Listings";
		const InActiveListingLink = "/inactivelistingmanager";
		const ActiveListingLink = "/mylistingmanager";
		const titleSection =
			<>
				<h3 className="font-bold text-DarkNavyBlue">
					<Link href={ListingType === "Inactive" ? InActiveListingLink : ActiveListingLink}
						className="text-DarkNavyBlue">
						{ListingType === "Inactive" ? InActiveListingsTitle : ActiveListingsTitle}
					</Link>
				</h3>
				
				<h6 className="font-bold text-light-blue text-xs">
					<Link
						href={ListingType === "Inactive" ? ActiveListingLink : InActiveListingLink}
						className="text-light-blue text-xs"
					>
						{ListingType === "Inactive" ? ActiveListingsTitle : InActiveListingsTitle}
					</Link>
				</h6>
			</>;
		
		return titleSection;
	};
	

	return (
		<div className="flex flex-row items-center justify-center p-3">
			<div className="w-2/12">
				<QuickSearch />
			</div>

			<div className="text-center w-full">
				{getTitleSection()}
			</div>

			<div>
				<Button color="default" radius="none" size="sm"
					as={Link}
					href="/enterlisting"
					className="uppercase font-bold text-white bg-LightBlue2 py-1 px-5 tracking-wider rounded">
					Add Listing <PlusIcon className="text-white w-4 h-4" />
				</Button>
			</div>
		</div>
	);
};

export default TableActions;
