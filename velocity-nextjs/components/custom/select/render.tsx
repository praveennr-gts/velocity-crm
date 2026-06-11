"use client";

import { forwardRef } from "react";
import { 
	Select, SelectItem
} from "@nextui-org/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCaretDown } from "@fortawesome/free-solid-svg-icons";

type Interval = {
	id: string | number;
	value: string;
	text: string;
};

type LeadIntervalSelectProps = {
	options: Interval[];
	defaultValue: string;
	ariaLabel: string;
	onChange?: (_value: any) => void;
	classNames?: any;
};

const LeadIntervalSelect = forwardRef<any, LeadIntervalSelectProps>(
	({
		options,
		defaultValue,
		ariaLabel,
		onChange,
		classNames
	}, ref) => (
		<Select
			ref={ref}
			variant="bordered"
			placeholder=""
			radius="none"
			selectorIcon={
				<FontAwesomeIcon
					icon={faCaretDown}
					style={{
						width: "11px", height: "11px", top: "5px", right: "4px"
					}}
				/>
			}
			popoverProps={{ offset: 0 }}
			classNames={classNames}
			defaultSelectedKeys={[defaultValue]}
			onChange={(e: any) => onChange?.(e.target.value)}
			aria-label={ariaLabel}
		>
			{options.map(data => (
				<SelectItem
					key={data.id}
					hideSelectedIcon
					classNames={{
						base: "rounded-none pl-2 pr-0 text-[#666] data-[hover=true]:bg-[#1b75d0] data-[selectable=true]:focus:bg-[#1b75d0] data-[hover=true]:text-[#fff] data-[selectable=true]:focus:text-[#fff]",
						title: "text-xs"
					}}
				>
					{data.text}
				</SelectItem>
			))}
		</Select>
	)
);

LeadIntervalSelect.displayName = "LeadIntervalSelect";

export default LeadIntervalSelect;
