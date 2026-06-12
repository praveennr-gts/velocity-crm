import React, { 
	useEffect, useState
} from "react";
import { useAppSelector } from "@/store/hooks";

// Interfaces
import { IGetLastPublishDate } from "@/interfaces/components/BrokerWebsiteManagement/IGetLastPublishDate";
import { LeadCount } from "@/interfaces/components/Dashboard/IGetLeadSummary";
// Recharts
import {
	BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip
} from "recharts";
// import { RechartsDevtools } from "@recharts/devtools";
import type { TooltipContentProps } from "recharts";
import type {
	NameType, ValueType
} from "recharts/types/component/DefaultTooltipContent";
// FontAwesome
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faFilter } from "@fortawesome/free-solid-svg-icons";
// Components
import LeadIntervalSelect from "@/components/custom/select/render";
import { baseSelectClassNames } from "@/components/primitives";

type BarData = {
	date: string;   // "YYYY-MM-DD"
	month: string;  // "MM YY"
	value: number;
};

export default function LeadSummaryBarChart() {
	const [selectedInterval, setSelectedInterval] = useState("8");
	const [leadSummaryData, setLeadSummaryData] = useState<any[]>([]);

	const getLastPublishData = useAppSelector(state => state.getLastPublishDate) as IGetLastPublishDate,
		lastPublishDate = getLastPublishData?.Data?.LastPublishDate,
		isLastPublish = lastPublishDate !== null && "undefined" !== typeof lastPublishDate;

	const selectClassNames = {
		...baseSelectClassNames,
		base: "mt-0",
		innerWrapper: "w-full",
		listboxWrapper: "border border-[#d7d7d7]",
		trigger: [
			...baseSelectClassNames.trigger,
			"bg-[#9c9c9c]",
			"rounded",
			"w-32",
			"h-6",
			"min-h-6"
		],
		value: "text-[10px] text-[#fff] group-data-[has-value=true]:text-[#fff] uppercase"
	};

	const leadsIntervals = [ {
		id: 8,
		value: "8",
		text: "Past 12 Months"
	}, {
		id: 10,
		value: "10",
		text: "Current Year"
	}, {
		id: 11,
		value: "11",
		text: "Previous Year"
	} ];

	const todaysDate = new Date(),
		currentYear = todaysDate.getFullYear().toString() + "-",
		tempData: any[] = [];

	for (let month = 1; month <= 12; month++) {
		tempData.push({
			Key: currentYear + month + "-01",
			Value: 9.5
		});
	}

	const generateDataPoints = (tempData: LeadCount[]) => {
		const barData = tempData.map((item: any) => {
			return {
				date: item.Key,
				month: new Intl.DateTimeFormat("en-US", {
					month: "short",
					year: "2-digit"
				}).format(new Date(item.Key)),
				value: item.Value
			};
		});

		return barData;
	};	

	useEffect(() => {
		if (!isLastPublish) {
			const data = generateDataPoints(tempData);
			setLeadSummaryData(data);
		}
		else {
			getLeadSummary(parseInt(selectedInterval));
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isLastPublish]);

	const handleIntervalsChange = (value: string) => {
		setSelectedInterval(value);
		getLeadSummary(parseInt(value));
	};

	const getLeadSummary = async (interval: number) => {
		if (isLastPublish) {
			const requestPayload = {
				mode: interval,
				IdContactStatus: null
			};

			try {
				setLeadSummaryData([]);
				const response = await fetch(
					"/api/dashboard/getLeadSummary",
					{
						method: "POST",
						headers: {
							"Content-Type": "application/json"
						},
						body: JSON.stringify(requestPayload)
					});

				if (response.ok) {
					const responseData = await response.json(),
						leadSummary: LeadCount[] = responseData?.data?.Data?.leadCount;

					const dataPoints = generateDataPoints(leadSummary);
					// const dataPoints = generateDataPoints(tempData);

					setLeadSummaryData(dataPoints);					
				}
				else {
					console.error("Failed to get lead summary data");
				}
			}
			catch (error) {
				console.error("Error getting lead summary data:", error);
			}
		}
	};

	const CustomTooltip = ({
		active,
		payload,
		coordinate
	}: TooltipContentProps<ValueType, NameType>) => {

		if (!active || !payload || payload.length === 0 || !coordinate) {
			return null;
		}

		const data = payload[0].payload as BarData,
			dateObj = new Date(data.date),
			formattedDate = `${String(dateObj.getMonth() + 1).padStart(2, "0")}/${String(
				dateObj.getDate()
			).padStart(2, "0")}`;

		return (
			<>
				{data?.value !== 0 && (
					<div
						style={{
							position: "absolute",
							left: coordinate.x,
							top: coordinate.y,
							background: "#999",
							color: "#fff",
							padding: "4px 8px",
							fontSize: "11px",
							borderRadius: "2px",
							pointerEvents: "none",
							whiteSpace: "nowrap"
						}}
					>
						{formattedDate}: {data.value}
					</div>
				)}
			</>
		);
	};

	const maxValue = Math.max(...leadSummaryData.map((d: any) => d.value), 0);
	const getNiceStep = (maxValue: number) => {
		const roughStep = maxValue / 5;
		const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
		const normalized = roughStep / magnitude;

		if (normalized <= 1) {
			return 1 * magnitude;
		}
		if (normalized <= 2) {
			return 2 * magnitude;
		}
		if (normalized <= 5) {
			return 5 * magnitude;
		}

		return 10 * magnitude;
	};

	const step = getNiceStep(maxValue);
	const maxDomain = Math.ceil(maxValue / step) * step;

	const ticks = Array.from(
		{ length: maxDomain / step + 1 },
		(_, i) => i * step
	);

	return (
		<>
			<div className="flex justify-between items-center bg-[#8d8d8d] rounded-t-lg text-xs text-white font-semibold h-10 uppercase pl-3">
				<div className="flex">
					<FontAwesomeIcon icon={faFilter} style={{fontSize: "16px"}} /> 
					<span className="ml-1">Lead Summary</span>
				</div>

				<div className="mr-3">
					<LeadIntervalSelect
						options={leadsIntervals}
						defaultValue="8"
						ariaLabel="Lead Summary Intervals"
						onChange={handleIntervalsChange}
						classNames={selectClassNames}
					/>
				</div>
			</div>

			<div className="relative border border-solid border-[#d7d7d7] p-4">
				<BarChart
					style={{
						width: "100%", maxWidth: "100%", maxHeight: "50vh", aspectRatio: 1.618
					}}
					responsive
					data={leadSummaryData}
					margin={{
						top: 30,
						right: 0,
						left: 0,
						bottom: 10
					}}
				>
					<CartesianGrid 
						stroke="#e2e2e2"
						strokeDasharray="8 8"
						strokeOpacity="0.7"
						horizontal={true}
						vertical={false}
					/>
					<XAxis 
						dataKey="month"
						axisLine={{
							stroke: "#e2e2e2"
						}}
						fontSize={12}
						fill="#54565a"
						tickSize={0}
						tickMargin={20}
					/>
					<YAxis 
						width="auto" 
						fill="#54565a"
						fontSize={12}
						axisLine={false} 
						tickLine={false}
						domain={[0, maxDomain]}
						ticks={ticks}
					/>
					<Tooltip
						animationDuration={400}
						animationEasing="ease"
						cursor={false}
						content={CustomTooltip}
						wrapperStyle={{ overflow: "visible" }}
					/>

					<Bar 
						dataKey="value"
						fill="#91a1c1"
						maxBarSize={50}
						activeBar={false}
					/>
					
				</BarChart>

				{!isLastPublish && (
					<div className="absolute left-0 right-0 bottom-0 top-0 flex items-center justify-center bg-black/30 z-10">
						<p className="text-white text-4xl">
							Data Available Upon Launch
						</p>
					</div>
				)}
			</div>
		</>
	);
}
