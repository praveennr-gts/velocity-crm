import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { IconProp } from "@fortawesome/fontawesome-svg-core";
import { faCaretDown } from "@fortawesome/free-solid-svg-icons";
import {
	useEffect, useRef
} from "react";
import { MODAL_SELECT_TRIGGER } from "@/components/ui/modal";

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
				data-open={open || undefined}
				className={MODAL_SELECT_TRIGGER}
			>
				<div className="flex items-center">
					<FontAwesomeIcon icon={selected.icon} color="#818cf8" size="xs" fontWeight={600} />
					<span className="text-[#555] text-[13px] ml-1 mr-1">{selected.label}</span>
				</div>
				<FontAwesomeIcon icon={faCaretDown} color="#818cf8" size="xs" fontWeight={600} />
			</button>

			{open && (
				<ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-[6px] border border-[#d4d4e8] bg-white shadow-sm">
					{phoneTypes.map(option => (
						<li
							key={option.value}
							onClick={() => {
								onSelect(option);
								setOpen(false);
							}}
							className="flex cursor-pointer items-center px-3 py-2 hover:bg-[#f5f3ff]"
						>
							<FontAwesomeIcon icon={option.icon} color="#818cf8" size="xs" fontWeight={600} />
							<span className="text-[#555] text-[13px] ml-1 mr-1">{option.label}</span>
						</li>
					))}
				</ul>
			)}
		</div>
	);
};

export default PhoneTypeDropdown;
