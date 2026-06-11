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

export default function OfficeManager(
	{
		ActiveListingsData,
		ActiveListingsCount,
		InActiveListingsData,
		InActiveListingsCount
	}: {
			ActiveListingsData: any,
			ActiveListingsCount: Number
			InActiveListingsData: any,
			InActiveListingsCount: Number,
	},
){

	const ViewName = "Office Results";
	const store = useAppStore();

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
				Maintitle={"Office Management"}
				ViewName={ViewName}
			/>

			<TableActions
			/>

			<TableView
			/>

		</section>
	);
}
