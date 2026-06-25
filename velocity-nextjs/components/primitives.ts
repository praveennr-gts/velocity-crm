import { tv } from "tailwind-variants";

export const title = tv({
	base: "tracking-tight inline font-semibold",
	variants: {
		color: {
			violet: "from-[#FF1CF7] to-[#b249f8]",
			yellow: "from-[#FF705B] to-[#FFB457]",
			blue: "from-[#5EA2EF] to-[#0072F5]",
			cyan: "from-[#00b7fa] to-[#01cfea]",
			green: "from-[#6FEE8D] to-[#17c964]",
			pink: "from-[#FF72E1] to-[#F54C7A]",
			foreground: "dark:from-[#FFFFFF] dark:to-[#4B4B4B]"
		},
		size: {
			sm: "text-3xl lg:text-4xl",
			md: "text-[2.3rem] lg:text-5xl leading-9",
			lg: "text-4xl lg:text-6xl"
		},
		fullWidth: {
			true: "w-full block"
		}
	},
	defaultVariants: {
		size: "md"
	},
	compoundVariants: [
		{
			color: [
				"violet",
				"yellow",
				"blue",
				"cyan",
				"green",
				"pink",
				"foreground"
			],
			class: "bg-clip-text text-transparent bg-gradient-to-b"
		}
	]
});

export const subtitle = tv({
	base: "w-full md:w-1/2 my-2 text-lg lg:text-xl text-default-600 block max-w-full",
	variants: {
		fullWidth: {
			true: "!w-full"
		}
	},
	defaultVariants: {
		fullWidth: true
	}
});

export const flatTabStyles = {
	base: "bg-[#ccc] px-4 pt-4 pb-0 border-b",
	tabList: "gap-0 p-0",
	tab: "shadow-none transition-none border border-b-0 min-h-11",
	tabContent: "text-xs font-bold",
	panel: "p-0"
};

// Segmented tabs styled to match the contacts ActivityModal: full-width,
// uppercase, active = indigo text on a light-indigo (#ede9fe) fill, inactive =
// muted gray on #eceef2, with thin dividers and a bottom border.
export const modalTabStyles = {
	// NOTE: the NextUI Tabs `base` slot wraps ONLY the [role=tablist] and is a
	// flex sibling of `panel`. It must HUG the tab bar (flex-shrink-0) — giving
	// it flex-1 made it compete with the panel and collapse to a ~21px sliver,
	// clipping the tab bar (CLM-19695). The height-constrained parent + the
	// `panel` slot (flex-1, overflow-y-auto) own the scroll region.
	base: "w-full flex flex-col flex-shrink-0",
	tabList: "w-full flex-shrink-0 gap-0 p-0 rounded-none bg-[#eceef2] border-b border-[#b0b8c4]",
	tab: "flex-1 h-auto px-2 py-[13px] rounded-none border-r border-[#b0b8c4] last:border-r-0 data-[hover-unselected=true]:opacity-100",
	tabContent: "text-[10px] font-semibold uppercase tracking-[.3px] text-[#94a3b8] group-data-[selected=true]:text-crm-primary group-data-[selected=true]:font-bold",
	cursor: "rounded-none shadow-none bg-[#ede9fe]",
	panel: "p-0 flex-1 min-h-0 overflow-y-auto"
};

export const NextUIInputStyles = {
	label: "text-xs left-0",
	input: [
		"bg-white",
		"text-black/90 dark:text-white/90",
		"placeholder:text-default-700/50 dark:placeholder:text-white/60",
		"text-xs"
	],
	innerWrapper: "bg-transparent",
	inputWrapper: [
		"bg-white",
		"rounded-none",
		"border",
		"hover:bg-white",
		"group-data-[focus=true]:bg-white"
	]
};

export const baseInputClassNames = {
	input: [
		"text-[#666]",
		"font-normal",
		"text-xs"
	],
	inputWrapper: [
		"bg-white",
		"hover:bg-white",
		"border border-solid",
		"border-[#d7d7d7]",
		"data-[focus=true]:bg-white",
		"group-data-[focus=true]:bg-white",
		"data-[hover=true]:bg-white",
		"rounded-none",
		"px-2"
	]
};

export const baseSelectClassNames = {
	base: "w-full",
	label: "text-[#5f5f5f] group-data-[filled=true]:text-[#5f5f5f] text-[11px] font-normal before:content-['*'] before:text-[#666] after:content-['']",
	popoverContent: "rounded-none p-0",
	listbox: "p-0",
	listboxWrapper: "border border-solid border-black",
	trigger: [
		"pl-2",
		"bg-[#fff]",
		"border",
		"border-[#d7d7d7]",
		"[&[data-hover=true]]:border-[#d7d7d7]",
		"data-[focus=true]:border-[#d7d7d7]",
		"data-[open=true]:border-[#d7d7d7]"
	],
	value: "text-xs text-[#666] group-data-[has-value=true]:text-[#666]"
};

