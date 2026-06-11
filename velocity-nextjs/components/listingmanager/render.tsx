"use client";

import { useEffect } from "react";

import HeaderView from "./templates/header";
import TableActions from "./templates/table-actions";
import TableView from "./templates/table";

import {
	useAppStore 
} from "@/store/hooks";

import {
	setInActiveListings, setInActiveListingsCount, clearInActiveListings
} from "@/store/slices/Listings/InActiveListingsState";

import {
	setActiveListings, setActiveListingsCount, clearActiveListings
} from "@/store/slices/Listings/ActiveListingsState";

export default function ListingManager(
	{
		ListingType,
		ActiveListingsData,
		ActiveListingsCount,
		InActiveListingsData,
		InActiveListingsCount
	}: {
			ListingType: String,
			ActiveListingsData: any, // IMyListingsData,
			ActiveListingsCount: Number
			InActiveListingsData: any, // IListingsData,
			InActiveListingsCount: Number,
	},
){

	const ViewName = ListingType + " Listings";
	const store = useAppStore();

	// console.log(store.getState());

	// const storeSelector = useAppSelector(store => store);
	// const activelistings = storeSelector.activelistings;
	// const inactivelistings = storeSelector.inactivelistings;


	// console.log("ActiveListings: ", activelistings);
	// console.log("InActiveListings: ", inactivelistings);

	useEffect(() => {

		const fetchData = async () => {
			if (InActiveListingsData || InActiveListingsCount) {
				store.dispatch(setInActiveListings(InActiveListingsData));
				store.dispatch(setInActiveListingsCount(InActiveListingsCount));
			}
			else {
				store.dispatch(clearInActiveListings());
			}

			if (ActiveListingsData || ActiveListingsCount) {
				store.dispatch(setActiveListings(ActiveListingsData));
				store.dispatch(setActiveListingsCount(ActiveListingsCount));
			}
			else {
				store.dispatch(clearActiveListings());
			}

		};

		fetchData()
			.catch(console.error);

	}, [store, InActiveListingsCount, ActiveListingsCount, InActiveListingsData, ActiveListingsData]);

	return (
		<section>

			<HeaderView
				Maintitle={"Listing Management"}
				ViewName={ViewName}
			/>

			<TableActions
				ListingType={ListingType}
			/>

			<TableView
				ListingType={ListingType}
			/>

		</section>
	);
}
