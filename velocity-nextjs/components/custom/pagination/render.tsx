import React from "react";
import {
	Pagination, Button, cn 
} from "@nextui-org/react";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faCaretLeft, faCaretRight 
} from "@fortawesome/free-solid-svg-icons";

const CustomPagination = (
	props: { 
        pageLength?:any,
        currentPage?:any,
        onChange?: any,
		isTableLoading?: boolean
    }
) => {

	const {
		pageLength,
		currentPage,
		onChange,
		isTableLoading
	} = props;

	return (
		<>
			<Pagination
				isCompact
				disableCursorAnimation
				showControls
				color="primary"
				size="sm"
				page={currentPage}
				total={pageLength}
				classNames={{
					base: "flex flex-wrap items-center"
				}}
				isDisabled={isTableLoading}
				onChange={onChange}
				renderItem={({
					ref,
					value,
					isActive,
					page,
					onNext,
					onPrevious,
					setPage
					// className
				}) => {
					if (value === "next") {
						return (
							<>
								<Button
									key={value}
									isDisabled={page - 1 === pageLength}
									className="p-0 m-0.5 w-[20px] min-w-[20px] h-[20px] text-[12px] bg-[#999] text-[#fff] rounded-[4px] hover:bg-[#000c5b]"
									onClick={onNext}
								>
									<FontAwesomeIcon icon={faCaretRight} className="text-white" />
								</Button>
							</>
						);
					}
                
					if (value === "prev") {
						return (
							<>
								<Button
									key={value}
									isDisabled={page === 0}
									className="p-0 m-0.5 w-[20px] min-w-[20px] h-[20px] text-[12px] bg-[#999] text-[#fff] rounded-[4px] hover:bg-[#000c5b]"
									onClick={onPrevious}
								>
									<FontAwesomeIcon icon={faCaretLeft} className="text-white"/>
								</Button>
							</>
						);
					}

					if (value === "dots") {
						return (
							<>
								<Button key={value} className="p-0 m-0.5 w-[20px] min-w-[20px] h-[20px] text-[12px] bg-[#fff] rounded-[4px]">
                            ...
								</Button>
							</>
						);
					}

					return (
						<>
							<Button
								key={value}
								ref={ref}
								className={cn("p-0 m-0.5 w-[20px] min-w-[20px] h-[20px] text-[12px] bg-[#999] text-[#fff] rounded-[4px] hover:bg-[#000c5b]",
									isActive && "bg-[#000c5b]")
								}
								onClick={() => setPage(value)}
							>
								{value}
							</Button>
						</>
					);
				}}
			/>
		</>
	);
};

export default CustomPagination;
