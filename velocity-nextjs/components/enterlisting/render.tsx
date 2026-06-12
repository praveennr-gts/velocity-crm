"use client";

import { useEffect } from "react";

import {
	Button, Tabs, Tab, Card, CardBody 
} from "@nextui-org/react";

import SpecificationsTabContent from "./templates/specifications";
import AmenitiesTabContent from "./templates/amenities";
import PhotosTabContent from "./templates/photos";
import FloorplanTabContent from "./templates/floorplan";
import MultimediaTabContent from "./templates/multimedia";
import { flatTabStyles } from "../primitives";

import { EnterListingOptions } from "@/interfaces/components/IEnterListingOptions";
import { AmenitiesList } from "@/interfaces/components/IGetAmenities";

import { useAppStore } from "@/store/hooks";
import {
	setEnterListingOptions, clearEnterListingOptions
} from "@/store/slices/EnterListingsOptionsState";
import {
	clearAmenitiesList, setAmenitiesList
} from "@/store/slices/AmenitiesListState";

export default function Enterlisting(
	{
		enterlistingOptions, amenitiesList 
	}: { enterlistingOptions: EnterListingOptions, amenitiesList: AmenitiesList },
) {

	const tabs: Array<{
		id: string;
		label: string;
		template: string;
	}> = [
		{
			id: "specifications",
			label: "specifications",
			template: "SpecificationsTabContent"
		},
		{
			id: "amenities",
			label: "amenities",
			template: "AmenitiesTabContent"
		},
		{
			id: "photos",
			label: "photos",
			template: "PhotosTabContent"
		},
		{
			id: "floorplan",
			label: "floorplan",
			template: "FloorplanTabContent"
		},
		{
			id: "multimedia",
			label: "multimedia",
			template: "MultimediaTabContent"
		}
	];
    
	const getTabTemplate = (id: string) => {
		switch (id) {
			case "specifications":
				return <SpecificationsTabContent id={id} />;
        
			case "amenities":
				return <AmenitiesTabContent id={id} />;
        
			case "photos":
				return <PhotosTabContent id={id} />;
        
			case "floorplan":
				return <FloorplanTabContent id={id} />;
                
			case "multimedia":
				return <MultimediaTabContent id={id} />;
        
			default:
				return null;
		}
	};

	const store = useAppStore();

	useEffect(() => {

		const fetchData = async () => {

			if (enterlistingOptions) {
				store.dispatch(setEnterListingOptions(enterlistingOptions));
			}
			else {
				store.dispatch(clearEnterListingOptions());
			}
			
			if (amenitiesList) {
				store.dispatch(setAmenitiesList(amenitiesList));
			}
			else {
				store.dispatch(clearAmenitiesList());
			}
 
		};

		fetchData()
			.catch(console.error);
		
	}, [enterlistingOptions, amenitiesList, store]);



	return (
		<section>
                
			<div className="flex w-full flex-row items-center justify-between p-5 bg-DarkNavyBlue">
				<h3 className="text-white font-bold text-sm uppercase">
					Listing Management
				</h3>

				<Button color="default" radius="none" size="sm"
					className="uppercase font-bold text-DarkNavyBlue py-1 px-5 tracking-wider rounded">
					Publish
				</Button>
			</div>

				
			<div className="flex w-full flex-col">
				<Tabs aria-label="Enterlisting tabs" items={tabs} fullWidth={true}
					radius="none"
					classNames={flatTabStyles}>
					{item => (
						<Tab key={item.id} title={item.label.toLocaleUpperCase()}>
							<Card shadow="none" radius="none" className="p-0 bg-transparent">
								<CardBody className="p-0 bg-transparent">
									{getTabTemplate(item?.id)}
								</CardBody>
							</Card>
						</Tab>
					)}
				</Tabs>
			</div>  
			

		</section>
	);
}
