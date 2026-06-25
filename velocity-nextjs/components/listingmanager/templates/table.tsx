"use client";

import React from "react";
import {
	useAppSelector, useAppStore
} from "@/store/hooks";

import {
	Table,
	TableHeader,
	TableColumn,
	TableBody,
	TableRow,
	TableCell,
	Pagination,
	Button,
	Link,
	Image,
	Modal,
	ModalContent,
	ModalHeader,
	ModalBody,
	ModalFooter,
	useDisclosure
} from "@nextui-org/react";


import {
	IListingsData
} from "@/interfaces/components/IEnterListingsByStatus";

import {
	IMyListingsData
} from "@/interfaces/components/IMyListings";

import {
	GlobeAmericasIcon,
	BellAlertIcon,
	ArrowRightEndOnRectangleIcon,
	TrashIcon,
	PencilSquareIcon
} from "@heroicons/react/20/solid";

import { setActiveListings } from "@/store/slices/Listings/ActiveListingsState";
import { useStateGlobal } from "@/misc/hooks/useStateGlobal";
import { modalFixProps, modalFixClassNames } from "@/lib/ui/modalLayout";

export default function TableView(
	{
		ListingType
	}: {
		ListingType: String
	},
) {

	const store = useAppStore();
	const [currentPage, setCurrentPage, prevPageRef, prevPage] = useStateGlobal(1); 
	const {
		isOpen, onOpen, onOpenChange
	} = useDisclosure();

	// TODO: Remove this console.lg later
	console.log("Current Page: " + currentPage);
	console.log("Prev Pageref: " + prevPageRef);

	const getListingsData = () => {

		const listingData = ListingType === "Inactive"
			? useAppSelector(state => state.inactivelistings) as IListingsData
			: useAppSelector(state => state.activelistings) as IMyListingsData;
		
		return listingData;
	};

	const enterListingMediaTypeEnum = {
		photo: 1,
		floorPlan: 4,
		video: 32,
		virtualTour: 16,
		threeDTour: 4096
	};

	const NoListingImage = "https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/templatestudio/no-image.png";

	const user = useAppSelector(state => state.user);
	const userAuth = (user as any)?.FedAuth;

	const ListingsData = getListingsData() as IListingsData;
	const rowsPerPage = 10;
	const maxRecords = 500;
	const listingRecords = ListingsData?.totalListingCount > maxRecords
		? maxRecords
		: ListingsData?.totalListingCount;
	const pageLength = Math.ceil(listingRecords / rowsPerPage);

	// console.log(ListingsData);

	const getPropertyThumbnail = function (listing: any) {
		let propertyThumbnail;

		if (ListingType === "Inactive") {
			propertyThumbnail = listing.EnterListingsMultimedia
				.filter((media: any) => media.Type === enterListingMediaTypeEnum.photo)
				.shift();
		}
		else {
			propertyThumbnail = listing.PropertyThumbnail;
		}

		return propertyThumbnail;
	};

	const rows = ListingsData?.listings?.map((listing, index) => {
		return {
			"Key": index,
			"AddressDisplay": listing.AddrDisplay,
			"Price": listing.Price,
			"Bedroom": listing.Bedroom,
			"BathsFull": listing.BathsFull,
			"SqFeetInterior": listing.SqFeetInterior,
			"DecodePropertyType": listing.DecodePropertyType,
			"ProcessStatusName": listing.ProcessStatusName,
			"ContactNames": listing.SellerName,
			"CodeMarketStatus": listing.CodeMarketStatus,
			"DateNewSource": listing.DateNewSource,
			"propertywebsite": listing.IsPropertyWebsiteAvailable,
			"propertyThumbnail": getPropertyThumbnail(listing),
			"AddrState": listing.AddrState,
			"AddrStateAbbr": listing.AddrStateAbbr,
			"AddrCity": listing.AddrCity,
			"AddrZip": listing.AddrZip,
			"IdListing": listing.IdListing,
			"Actions": ""
		};
	});

	const columns = [{
		label: "Address",
		key: "AddressDisplay",
		name: "address",
		width: "160px",
		orderable: false
	}, {
		label: "Price",
		key: "Price",
		name: "price",
		width: "100px",
		orderable: true
	}, {
		label: "Beds",
		key: "Bedroom",
		name: "bedroom",
		width: "70px",
		orderable: false
	}, {
		label: "Baths",
		key: "BathsFull",
		name: "baths",
		width: "80px",
		orderable: false
	}, {
		label: "Sq Ft",
		key: "SqFeetInterior",
		name: "sqft",
		width: "80px",
		orderable: false
	}, {
		label: "Property Type",
		key: "DecodePropertyType",
		name: "propertytype",
		width: "150px"
	}, {
		label: "Status",
		key: "ProcessStatusName",
		name: "processstatus",
		width: "80px"
	}, {
		label: "Seller",
		key: "ContactNames",
		name: "seller",
		width: "80px",
		orderable: false
	}, {
		label: "",
		key: "Actions",
		name: "actions",
		width: "35px",
		orderable: false
	}];

	if (ListingType === "Active") {

		columns.splice(0, 0, {
			key: "checkbox",
			label: " ",
			name: "checkbox",
			width: "80px",
			orderable: false
		});

		columns.splice(columns.length - 1, 0, {
			key: "propertywebsite",
			label: "Property Website",
			name: "propertywebsite",
			width: "80px",
			orderable: false
		});

	}

	// console.log(getKeyValue(rows[0], "1"));

	const newDataLoad = async (newPage: number) => {
		// console.log("NewPage :" + newPage);
		// console.log("PrevPage :" + prevPage?.current);
		if (newPage !== prevPage?.current) {
			const from = (newPage - 1) * rowsPerPage;
			const to = newPage * rowsPerPage;

			const reponse = await fetch(
				"/api/viewmylistings",
				{
					method: "POST",
					body: JSON.stringify({
						token: userAuth,
						from: from,
						to: to,
						orderBy: "Price",
						orderAscending: "false",
						includeAdditionalData: true
					})
				}
			);

			const data = await reponse.json();
			const MyListings = data?.Data?.Data?.listings;

			store.dispatch(setActiveListings(MyListings));
		}

	};

	const renderCell = React.useCallback((listing: any, columnKey: any) => {
		const marketStatusEnumByID: Record<number, string> = {
			1: "Available",
			2: "Contract Pending",
			4: "Sold",
			16: "Under Contract",
			32: "Rented"
		};

		const getProcessStatusColumnValues = function (listing : any) {
			return ListingType === "Active"
				?
				<>
					<div>{marketStatusEnumByID[listing.CodeMarketStatus]}</div>
					<div>{listing.DateNewSource}</div>
				</>
				:
				<>
					{listing.ProcessStatusName}
				</>;
		};

		const getActionButtons = function (listing: any) {
			return ListingType === "Active"
				?
				<>
					<Button isIconOnly size="sm">
						<BellAlertIcon className="w-5 h-5" />
					</Button>
	
					<Button isIconOnly
						size="sm"
						as={Link}
						href="/enterlisting"
					>
						<ArrowRightEndOnRectangleIcon className="w-5 h-5" />
					</Button>
				</>
				:
				<>
					<Button isIconOnly size="sm">
						<PencilSquareIcon className="w-5 h-5" />
					</Button>
	
					<Button isIconOnly size="sm" onPress={onOpen} data-id={listing.IdListing}>
						<TrashIcon className="w-5 h-5" />
					</Button>
					<Modal isOpen={isOpen} onOpenChange={onOpenChange} radius="none" size="xl" {...modalFixProps} classNames={{
						...modalFixClassNames,
						header: "p-3 bg-gray-200",
						body: "p-5",
						footer: "justify-center bg-gray-400"
					}}>
						<ModalContent>
							{onClose => (
								<>
									<ModalHeader className="flex flex-col gap-1 uppercase">
										Delete Inactive Listing
									</ModalHeader>
									<ModalBody>
										<p className="text-xs">
											Are you sure you want to delete this Inactive listing
										</p>
									</ModalBody>
									<ModalFooter>
										<Button color="default" onPress={onClose}>
											Cancel
										</Button>
										<Button color="primary" onPress={onClose}>
											Delete
										</Button>
									</ModalFooter>
								</>
							)}
						</ModalContent>
					</Modal>
				</>;
		};

		const getAddressColumnValues = function (listing: any) {
			let columnValue;
			const state = listing.AddrStateAbbr || listing.AddrCity.split(",")[1];
			let thumbnailSrc = ListingType === "Active" ? listing.propertyThumbnail : listing.propertyThumbnail?.Path;
	
			thumbnailSrc = thumbnailSrc === "" ? NoListingImage : thumbnailSrc;
	
			columnValue =
				<div className="flex">
					<Image
						alt="listing"
						src={thumbnailSrc}
						radius="none"
						fallbackSrc={NoListingImage}
						width={70}
					/>
					<div className="ml-3">
						<p>{listing.AddressDisplay}</p>
						<p>{listing.AddrCity}, {state}, {listing.AddrZip}</p>
					</div>
				</div>;
	
			return columnValue;
		};

		const cellValue = listing[columnKey];
		switch (columnKey) {
			case "address":
				return (
					<>
						{getAddressColumnValues(listing)}
					</>
				);
			case "price":
				return (
					<>
						{listing.Price}
					</>
				);
			case "bedroom":
				return (
					<>
						{listing.Bedroom}
					</>
				);
			case "baths":
				return (
					<>
						{listing.BathsFull}
					</>
				);
			case "sqft":
				return (
					<>
						{listing.SqFeetInterior}
					</>
				);
			case "propertytype":
				return (
					<>
						{listing.DecodePropertyType}
					</>
				);
			case "processstatus":
				return (
					<>
						{getProcessStatusColumnValues(listing)}
					</>
				);
			case "seller":
				return (
					<>
						{listing.ContactNames}
					</>
				);
			case "propertywebsite":
				return (
					<>
						<Button isIconOnly color={listing.propertywebsite ? "default" : "success"} size="sm">
							<GlobeAmericasIcon className="w-5 h-5" />
						</Button>
					</>
				);
			case "actions":
				return (
					<div className="relative flex items-center gap-2">
						{getActionButtons(listing)}
					</div>
				);
			default:
				return cellValue;
		}
	}, [ListingType, isOpen, onOpen, onOpenChange]);

	return (
		<>
			{/* <pre>
				{JSON.stringify(ListingsData, null, 2)}
			</pre> */}
			<Table
				aria-label="Listing Manager"
				shadow="none"
				radius="none"
				classNames={{
					wrapper: "p-0",
					th: "bg-gray-300 rounded-none",
					thead: "rounded-none",
					tr: "rounded-none"
				}}
			>
				<TableHeader columns={columns}>
					{column => <TableColumn
						key={column.name}
						allowsSorting={column.orderable}
					>
						{column.label}
					</TableColumn>}
				</TableHeader>
				<TableBody items={rows} emptyContent={"No Listings."}>
					{item => (
						<TableRow key={item.Key}>
							{columnKey => (<TableCell>{renderCell(item, columnKey)}</TableCell>)}
						</TableRow>
					)}
				</TableBody>
			</Table>
			<Pagination
				isCompact
				showControls
				initialPage={prevPage?.current || 0}
				total={pageLength}
				classNames={{
					base: "w-full bg-gray-300 m-0",
					wrapper: "rounded-none shadow-none flex-wrap w-full max-w-full justify-center ",
					cursor: "rounded-none bg-DarkNavyBlue min-w-6 w-6 h-6 text-xs text-white",
					item: "mx-1 min-w-6 w-6 h-6 bg-gray-400 text-white text-xs text-gray-100",
					prev: "rounded-none min-w-6 w-6 h-6 bg-gray-400 text-white text-xs",
					next: "rounded-none min-w-6 w-6 h-6 bg-gray-400 text-white text-xs"
				}}
				onChange={async (newPage) => {
					setCurrentPage(newPage, async (newPage) => {
						await newDataLoad(newPage);
					});
				}}
			/>
		</>
	);
}
