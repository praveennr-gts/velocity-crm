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

export const modalTabStyles = {
	base: "bg-[#eee] px-4 pt-4 pb-0 ",
	tabList: "gap-0 p-0 ",
	tab: "[aria-selected=false]:border-b bg-[#fff] rounded-tr-lg rounded-tl-lg shadow-none transition-none border-t border-r border-l border-solid border-[#ccc] min-h-11",
	tabContent: "text-[10px] font-bold text-[#58585a] group-data-[selected=true]:text-[#000c5b] rounded-none",
	cursor: "rounded-tr-lg rounded-tl-lg group-data-[selected=true]:border-b-0 group-data-[selected=true]:bg-[#f9f9f9] ",
	panel: "p-0"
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

