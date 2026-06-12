"use client";

import { useEffect } from "react";
import { 
	useAppStore, useAppSelector
} from "@/store/hooks";

import TableView from "./templates/table";
import { Data as IUserData } from "@/interfaces/global/IUserDetail";
import { IMyTicketsData } from "@/interfaces/components/SupportService/IGetTickets";
import { ISupportMemberList } from "@/interfaces/components/SupportService/IGetSupportMembers";
import { ISSLStatusData } from "@/interfaces/components/SupportService/IGetSSLStatus";
import { RoundRobinUser } from "@/interfaces/components/SupportService/IGetRoundRobinUsers";

import {
	setTickets, clearTickets 
} from "@/store/slices/SupportService/GetTicketsState";
import {
	setSupportMembersData, clearSupportMembersData 
} from "@/store/slices/SupportService/GetSupportMembersState";
import {
	setSSLStatusData, clearSSLStatusData 
} from "@/store/slices/SupportService/GetSSLStatusState";

export default function SupportService ( {
	getTicketsData,
	supportMembersList,
	sslStatusList,
	getRoundRobinUsersData
}: { 
    getTicketsData: IMyTicketsData,
    supportMembersList: ISupportMemberList,
    sslStatusList: ISSLStatusData,
    getRoundRobinUsersData: RoundRobinUser
}) {

	const store = useAppStore();

	const userDetail = useAppSelector(state => state.userDetail) as IUserData,
		idWebsite = userDetail?.user?.IdWebsite;

	useEffect(() => {

		const fetchData = async () => {

			if (getTicketsData) {
				store.dispatch(setTickets(getTicketsData));
			}
			else {
				store.dispatch(clearTickets());
			}

			if (supportMembersList) {
				store.dispatch(setSupportMembersData(supportMembersList));
			}
			else {
				store.dispatch(clearSupportMembersData());
			}

			if (sslStatusList) {
				store.dispatch(setSSLStatusData(sslStatusList));
			}
			else {
				store.dispatch(clearSSLStatusData());
			}
		};

		fetchData()
			.catch(console.error);

	}, [store, getTicketsData, supportMembersList, sslStatusList]);

	return (
		<section>
                
			<div className="flex w-full flex-row items-center justify-between p-5 bg-DarkNavyBlue">
				<h3 className="text-white font-bold text-sm capitalize">
                    Support Services
				</h3>

				<h3 className="text-white font-bold text-sm capitalize">
                    Request History
				</h3>
			</div>
			<div>
				{idWebsite &&
					<TableView
						GetRoundRobinUsersData={getRoundRobinUsersData}
					/>
				}
			</div>
		</section>
	);
}
