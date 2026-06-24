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
	GlobeAmericasIcon,
	TrashIcon,
	PencilSquareIcon,
	PowerIcon
} from "@heroicons/react/20/solid";

import { setActiveListings } from "@/store/slices/Listings/ActiveListingsState";
import { useStateGlobal } from "@/misc/hooks/useStateGlobal";
import { modalFixProps, modalFixClassNames } from "@/lib/ui/modalLayout";

export default function TableView() {

	const store = useAppStore();
	const [currentPage, setCurrentPage, prevPageRef, prevPage] = useStateGlobal(1); 
	const {
		isOpen, onOpen, onOpenChange
	} = useDisclosure();

	// TODO: Remove this console.lg later
	console.log("Current Page: " + currentPage);
	console.log("Prev Pageref: " + prevPageRef);

	const getListingsData = () => {

		const listingData = useAppSelector(state => state.activelistings) as IListingsData;
		
		return listingData;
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
			"propertyThumbnail": "",
			"AddrState": listing.AddrState,
			"AddrStateAbbr": listing.AddrStateAbbr,
			"AddrCity": listing.AddrCity,
			"AddrZip": listing.AddrZip,
			"IdListing": listing.IdListing,
			"Actions": ""
		};
	});

	const columns = [{
		label: "Office Name",
		key: "officeName",
		name: "officeName",
		width: "160px",
		orderable: false
	}, {
		label: "Office Address",
		key: "officeAddress",
		name: "officeAddress",
		width: "100px",
		orderable: true
	}, {
		label: "Phone",
		key: "phone",
		name: "phone",
		width: "70px",
		orderable: false
	}, {
		label: "Email",
		key: "email",
		name: "email",
		width: "80px",
		orderable: false
	}, {
		label: "Description",
		key: "description",
		name: "description",
		width: "80px",
		orderable: false
	}, {
		label: "MLS Link",
		key: "mlslink",
		name: "mlslink",
		width: "150px"
	}, {
		label: "Status",
		key: "status",
		name: "status",
		width: "80px"
	}, {
		label: "",
		key: "Actions",
		name: "actions",
		width: "35px",
		orderable: false
	}];

	const newDataLoad = async (newPage: number) => {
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
		const getProcessStatusColumnValues = function (listing : any) {
			return <>
				{listing.ProcessStatusName}
			</>;
		};

		const getActionButtons = function (listing: any) {
			return <>
				<Button isIconOnly size="sm">
					<PowerIcon className="w-5 h-5" />
				</Button>
				
				<Button isIconOnly size="sm">
					<PencilSquareIcon className="w-5 h-5" />
				</Button>
	
				<Button isIconOnly size="sm" onPress={onOpen} data-id={listing.IdListing}>
					<TrashIcon className="w-5 h-5" />
				</Button>
				<Modal isOpen={isOpen} onOpenChange={onOpenChange} radius="none" size="xl"
					{...modalFixProps}
					classNames={{
					...modalFixClassNames,
					header: "p-3 bg-gray-200",
					body: "p-5",
					footer: "justify-center bg-gray-400"
				}}>
					<ModalContent>
						{onClose => (
							<>
								<ModalHeader className="flex flex-col gap-1 uppercase">
										Delete Office
								</ModalHeader>
								<ModalBody>
									<p className="text-xs">
											Are you sure want to delete Office?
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
			let thumbnailSrc = listing.propertyThumbnail;
	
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
	}, [isOpen, onOpen, onOpenChange]);

	return (
		<>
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
				<TableBody items={rows} emptyContent={"No Offices."}>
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
