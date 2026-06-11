import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { IconProp } from "@fortawesome/fontawesome-svg-core";
import { faCaretDown } from "@fortawesome/free-solid-svg-icons";
import {
	useEffect, useRef 
} from "react";

type PhoneTypeOption = {
	value: string;
	label: string;
	icon: IconProp;
};

const PhoneTypeDropdown = (
	props: {
		open: boolean,
		setOpen: React.Dispatch<React.SetStateAction<boolean | null>>,
		selected: PhoneTypeOption,
		phoneTypes: PhoneTypeOption[],
		onSelect: (_option: PhoneTypeOption) => void
	}
) => {
	const {
		open,
		setOpen,
		selected,
		phoneTypes,
		onSelect
	} = props;
	
	const phoneDropdownRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		function handleClickOutside(e: MouseEvent) {
			if (
				open &&
				phoneDropdownRef.current &&
				!phoneDropdownRef.current.contains(e.target as Node)
			) {
				setOpen(null);
			}
		}

		document.addEventListener("mousedown", handleClickOutside);

		return () => {
			document.removeEventListener("mousedown", handleClickOutside);
		};
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open]);

	return (
		<div ref={phoneDropdownRef} 
			className="relative"
		>
			<button
				type="button"
				onClick={() => setOpen(!open)}
				className="flex w-full items-center justify-between rounded-none border border-[#d7d7d7] px-1 py-2 bg-white h-10"
			>
				<div className="flex items-center">
					<FontAwesomeIcon icon={selected.icon} color="#92a2c1" size="xs" fontWeight={600} />
					<span className="text-[#666] text-[11px] ml-1 mr-1">{selected.label}</span>
				</div>
				<FontAwesomeIcon icon={faCaretDown} color="#58585a" size="xs" fontWeight={600} />
			</button>

			{open && (
				<ul className="absolute z-10 w-full rounded border bg-white">
					{phoneTypes.map(option => (
						<li
							key={option.value}
							onClick={() => {
								onSelect(option);
								setOpen(false);
							}}
							className="flex cursor-pointer items-center px-1 py-1 hover:bg-gray-100"
						>
							<FontAwesomeIcon icon={option.icon} color="#92a2c1" size="xs" fontWeight={600} />
							<span className="text-[#666] text-[11px] ml-1 mr-1">{option.label}</span>
						</li>
					))}
				</ul>
			)}
		</div>
	);
};

export default PhoneTypeDropdown;
