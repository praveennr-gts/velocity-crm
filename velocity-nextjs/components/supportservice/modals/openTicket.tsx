"use client";

import React, {
	useRef, 
	useState,
	useEffect,
	useImperativeHandle,
	forwardRef
} from "react";

import {
	Input,
	Textarea
} from "@nextui-org/react";

import Image from "next/image";
import imageProxyLoader from "@/src/utils/imageLoader";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faEdit, faTrash, faFile, faClose, faPaperclip 
} from "@fortawesome/free-solid-svg-icons";

import {
	useAppSelector, useAppStore 
} from "@/store/hooks";

import {
	ModalContent, ModalBody, ModalFooter, Button
} from "@nextui-org/react";

import { Data as IUserData } from "@/interfaces/global/IUserDetail";
import {
	clearTicketData, setTicketData
} from "@/store/slices/SupportService/GetTicketState";
import {
	pushNotification
} from "@/store/slices/NotificationsModule";
import {
	AppModal, ModalHeaderBar, ConfirmBody, ConfirmFooter
} from "@/components/ui/modal";

export type OpenCommentsChatModalRefHandle = {
    open: (_idTicket: number) => void;
    close: () => void;
};

type ModalProps = {
    idTicket: number,
    isCommentModalOpened: (_status: boolean) => void;
    isCommentSubmitted: (_status: boolean) => void;
};

const OpenCommentsChatModal = forwardRef<OpenCommentsChatModalRefHandle, ModalProps>(({
	idTicket, isCommentModalOpened, isCommentSubmitted 
}, ref) => {
	const [ isOpenTicketModal, setIsOpenTicketModal ] = useState(false);
	const [ modalData, setModalData ] = useState<any | null>(null);

	useImperativeHandle(ref, () => {
		return {
			open: (idTicket: number) => {
				getTicketData(idTicket);
			},
			close: () => setIsOpenTicketModal(false)
		};
	});

	const [ showCommentDeleteModal, setCommentDeleteModal ] = useState(false);
	const [ isCommentHovered, setCommentHovered ] = useState(null);
	const [commentValues, setCommentValues] = useState({
		commentId: "",
		commentText: "",
		fileName: "",
		fileUrl: ""
	});
	const dataRef = useRef(modalData);

	const store = useAppStore();
	const userDetail = useAppSelector(state => state.userDetail) as IUserData;
	const idAppUser = userDetail?.user?.IdAppUser;

	const commentRef = useRef<HTMLTextAreaElement>(null);
	const commentScrollRef = useRef<null | HTMLDivElement>(null);
	const commentFileNameRef = useRef<any | HTMLLinkElement>(null);
	const commentFileUrlRef = useRef<any | HTMLSpanElement>(null);

	let intervalReloadComments = 60000;

	useEffect(() => {
		dataRef.current = modalData;

		const fetchData = async () => {
			if (modalData) {
				store.dispatch(setTicketData(modalData));
			}
			else {
				store.dispatch(clearTicketData());
			}
		};

		fetchData()
			.catch(console.error);

		doAnimateChatWindowToLastComment(modalData);

	}, [store, modalData]);

	useEffect(() => {
		if (commentRef.current) {
			const position = 1;
			commentRef.current.setSelectionRange(position, position);
			commentRef.current.focus();
		}

		const openTicketInterval = setInterval(() => {
			if (isOpenTicketModal) {
				getTicketData(idTicket);
			}
		}, intervalReloadComments);
  
		return () => clearInterval(openTicketInterval);

	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isOpenTicketModal]);

	const getTicketData = async(idTicket: any) => {
		const response = await fetch(
			"/api/supportservices/getTicket",
			{
				method: "POST",
				body: JSON.stringify({
					IdTicket: idTicket
				})
			}
		);

		const ticketData = await response.json();

		const data = JSON.stringify(ticketData);
		const parseData  = JSON.parse(data);

		if (response.ok) {
			setIsOpenTicketModal(true);
		}
		else {
			store.dispatch(pushNotification({
				title: "Support Services",
				message: ticketData.Message,
				type: "danger"
			}));
		}

		if (!isOpenTicketModal) {
			setCommentValues((preValues) => {
				return {
					...preValues,
					commentId: "",
					commentText: "",
					fileName: "",
					fileUrl: ""
				};
			});
		}
        
		setModalData(parseData);
		setIsOpenTicketModal(true);
		isCommentModalOpened(true);
	};

	const doAnimateChatWindowToLastComment = (modalData: any) => {
		if (modalData?.Comments?.length === 0) {
			return;
		}

		if (commentScrollRef.current) {
			const totalContentHeight = commentScrollRef.current.scrollHeight;

			commentScrollRef.current.scrollTo({
				top: totalContentHeight,
				left: 0,
				behavior: "smooth"
			});
		}
	};

	const processUserName = (commentIdAppUser: Number) => {
		const usersList: any = dataRef.current?.["Users"];

		if (usersList && usersList?.length > 0) {
			const currentUser = usersList.find((obj: { IdAppUser: any; }) => obj.IdAppUser === commentIdAppUser);
			return currentUser?.UserName || "";
		}
	};

	const processUserLogo = (commentIdAppUser: Number) => {
		const usersList: any = dataRef.current?.["Users"];

		if (usersList && usersList?.length > 0) {
			const currentUser = usersList.find((obj: { IdAppUser: any; }) => obj.IdAppUser === commentIdAppUser);

			return (
				<>
					{ currentUser?.UserLogo ?
						<Image
							loader={imageProxyLoader}
							alt={currentUser.UserName}
							src={ currentUser.UserLogo }
							height={40}
							width={40}
							className={ "w-[40px] h-[40px] leading-10 rounded-full mr-[5px] flex-shrink-0" }
						/>
						:
						<span className="w-[40px] h-[40px] leading-10 text-center text-[#d7d7d7] bg-[#999999] font-bold text-sm rounded-full mr-[5px] flex-shrink-0">
							{ getInitials(commentIdAppUser) }
						</span>
					}
				</>
			);
		}
		else {
			return (
				<>
					<span className="w-[40px] h-[40px] leading-10 text-center text-[#d7d7d7] bg-[#999999] font-bold text-sm rounded-full mr-[5px] flex-shrink-0">
						{ getInitials(commentIdAppUser) }
					</span>
				</>
			);
		}
	};

	const getInitials = (commentIdAppUser: Number) => {
		// const currentUser = modalData?.Users.find((obj: { IdAppUser: number; }) => obj.IdAppUser === commentIdAppUser);
		const usersList: any = dataRef.current?.["Users"];
		if (usersList && usersList.length > 0) {
			const currentUser = usersList.find((obj: { IdAppUser: number; }) => obj.IdAppUser === commentIdAppUser);

			let name = currentUser?.UserName || "undefined";
			if (typeof name === "undefined" || name === null) {
				return "?";
			}
			if (name.length < 3) {
				return name;
			}
        
			name = name.toUpperCase().split(" ");
			let str = "";
			const limit = name.length > 2 ? 2 : name.length;
			for (let i = 0; i < limit; i++) {
				str += name[i].substr(0, 1);
			}
			return str;
		}
		else {
			return "?";
		}
	};

	const processDateTime = (commentDateCreated: any, commentDateUpdated: any) => {
		let dateUpdated = null;

		const DateTimeFormat: Intl.DateTimeFormatOptions = {
			year: "numeric",
			month: "numeric",
			day: "numeric",
			hour: "numeric",
			minute: "numeric"
		};

		const now = new Date(parseInt(commentDateCreated.replace(/\D/g, "")));

		if ("undefined" !== typeof commentDateUpdated && commentDateUpdated !== null) {
			dateUpdated = new Date(parseInt(commentDateUpdated.replace(/\D/g, "")));
		}

		const postDate = dateUpdated !== null ? dateUpdated.toLocaleDateString("en-EN", DateTimeFormat) : now.toLocaleDateString("en-EN", DateTimeFormat);
        
		return postDate;
	};

	const editCommentHandler = (e: any) => {
		const commentsList: any = dataRef.current?.["Comments"];
		const idComment = e.currentTarget.dataset.id;

		if (commentsList && commentsList?.length > 0) {
			const currentComment = commentsList.find((obj: { IdComment: any; }) => obj.IdComment.toString() === idComment);

			const text = currentComment?.Text || "",
				currentFileName = currentComment?.AttachedName || "",
				currentFileUrl = currentComment?.AttachedUrl || "";

			setCommentValues((preValues) => {
				return {
					...preValues,
					commentId: idComment,
					commentText: text,
					fileName: currentFileName,
					fileUrl: currentFileUrl
				};
			});
		}
	};

	const handleCloseModal = () => {
		setCommentValues((preValues) => {
			return {
				...preValues,
				commentId: "",
				commentText: "",
				fileName: "",
				fileUrl: ""
			};
		});

		isCommentModalOpened(false);
	};

	const textAreaChangeHandler = (event: any) => {
		let {
			name, value 
		} = event.target;
		setCommentValues((prevValues) => {
			return {
				...prevValues, [name]: value 
			};
		});
	};

	const handleUploadImage = () => {
		const fileInput = document.getElementById("fileInput") as HTMLInputElement;
		const files = fileInput.files;

		if (files) {
			for (let i = 0; i < files.length; i++) {
				const file = files[i];
				addFiles(file);
			}
		}
	};

	const addFiles = async function (files: File) {
		const tag = "";
		const IdFileType = "10";
		const IdParentFile = "0";
		const postMessageToParent = "false";
		let formData = new FormData();

		formData.append("uploadedFile", files);
		formData.append("IdFileType", IdFileType);
		formData.append("Tag", tag);
		formData.append("IdParentFile", IdParentFile);
		formData.append("postMessageToParent", postMessageToParent);

		try {
			const response = await fetch(
				"/api/helpers/uploadPublicMulti",
				{
					method: "POST",
					body: formData
				});

			if (response.ok) {
				const responseData = await response.json();

				setCommentValues((prevValues) => {
					return {
						...prevValues,
						fileName: responseData.data[0].FileName,
						fileUrl: responseData.data[0].Url
					};
				});

				return responseData;
			}
			else {
				console.error("Failed to upload image");
			}
		}
		catch (error) {
			console.error("Error uploading image:", error);
		}
	};

	const submitCommentHandler = async function (e: any) { // FormEvent<HTMLFormElement>) {
		e.preventDefault();

		const IdComment = commentValues.commentId;
		const IdTicket = idTicket.toString();
		const IdAppUser = idAppUser;
		const Comment: any = commentRef.current?.value;
		const Text: string | undefined = commentRef.current?.value;
		const AttachedName = commentValues.fileName;
		const AttachedUrl = commentValues.fileUrl;

		if (Comment?.length < 2) {
			return;
		}

		try {
			const response = await fetch(
				"/api/supportservices/addComment",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify({
						IdComment,
						IdTicket,
						IdAppUser,                        
						Comment,
						Text,
						AttachedName,
						AttachedUrl
					})
				});

			if (response.ok) {
				setCommentValues((preValues) => {
					return {
						...preValues,
						commentId: "",
						commentText: "",
						fileName: "",
						fileUrl: ""
					};
				});

				getTicketData(idTicket);
				isCommentSubmitted(true);
			}
			else {
				console.error("Failed to add comment");
			}
		}
		catch (error) {
			console.error("Error adding comment:", error);
		}
	};

	const deleteCommentModalHandler = (e: any) => {
		const idComment = e.currentTarget.dataset.id;

		setCommentValues((preValues) => {
			return {
				...preValues,
				commentId: idComment
			};
		});

		setCommentDeleteModal(true);
	};

	const closeDeleteCommentModal = () => {
		setCommentDeleteModal(false);
	};

	const confirmToDeleteComment = async () => {
		const IdComment = parseInt(commentValues.commentId);
		const IdTicket = idTicket.toString();

		try {
			const response = await fetch(
				"/api/supportservices/deleteComment",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify({
						IdComment,
						IdTicket
					})
				});

			if (response.ok) {
				setCommentDeleteModal(false);
				getTicketData(idTicket);
			}
			else {
				store.dispatch(pushNotification({
					title: "Support Services",
					message: "Failed to remove comment",
					type: "danger"
				}));
			}
		}
		catch (error) {
			console.error("Error deleting comment:", error);
		}
	};

	const handleHideFileName = () => {
		setCommentValues((prevValues) => {
			return {
				...prevValues,
				fileName: "",
				fileUrl: ""
			};
		});
	};

	const handleMouseEnter = (e: any) => {
		const idComment = e.currentTarget.dataset.id;
		setCommentHovered(idComment);
	};

	return (

		<>
			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isOpenTicketModal}
				onOpenChange={setIsOpenTicketModal}
				onClose={handleCloseModal}
				backdrop="transparent"
				baseClassName="w-[500px] max-w-[500px]"
			>
				<ModalContent>
					{onClose => (
						<>
							<div className="flex flex-col fixed rounded-none w-[500px] sm:mx-0 sm:my-0 top-0 right-0 bottom-0 bg-[var(--modal-body)] border-l border-solid border-[var(--border)]">
								<ModalHeaderBar
									icon={<FontAwesomeIcon icon={faFile} />}
									title={modalData?.Ticket?.[0]?.Title || "Ticket"}
									subtitle={modalData?.Ticket?.[0] ? `Request ID #${modalData.Ticket[0].IdTicket}` : undefined}
									onClose={onClose}
								/>

								<div className="flex-grow"></div>

								<ModalBody className="bg-[var(--modal-body)] flex-auto justify-end p-0 min-h-0 overflow-y-auto">

									<div className="bg-[var(--modal-body)] p-[15px] pb-0 overflow-y-auto " ref={commentScrollRef}>
										<div className="">
											{ modalData?.Comments.map((comment: any) => (
												<>
													<div
														key={comment.IdComment}
														data-id={comment.IdComment}
														onMouseEnter={handleMouseEnter}
														onMouseLeave={() => setCommentHovered(null)}
														className={ idAppUser === comment.IdAppUser ? "flex mb-[15px] flex-row-reverse" : "flex mb-[15px]" }
													>
														{ idAppUser === comment.IdAppUser ? <div className="flex-row-reverse"></div> : processUserLogo(comment.IdAppUser) }

														<div className="flex-grow">
															<div className="flex justify-between text-[10px]">
																<div className="font-bold text-[#707070]">
																	{ idAppUser !== comment.IdAppUser ?
																		processUserName(comment.IdAppUser) :
																		<div>
																			{ comment.AttachedUrl && comment.AttachedName && (
																				<a ref={commentFileUrlRef} href={comment.AttachedUrl} target="_blank" className="text-[#91a1c1]">
																					<FontAwesomeIcon icon={faPaperclip} className="font-bold mr-[2px]" />
																					<span ref={commentFileNameRef} className="font-normal">{comment.AttachedName}</span>
																				</a>
																			)}
																		</div>
																	}
																</div>
																<div className="text-[#707070]">{ processDateTime(comment.DateCreated, comment.DateUpdated) }</div>
															</div>
															<div className={ idAppUser === comment.IdAppUser ? "bg-[#f0f2f5] text-[#666666] rounded min-h-[50px] mt-[5px] p-[10px] relative text-xs" : "bg-[#ffffff] text-[#666666] rounded min-h-[50px] mt-[5px] p-[10px] relative text-xs" }>
																<span>{comment.Text}</span>
																{ idAppUser === comment.IdAppUser && (
																	<>
																		<a className="absolute top-[5px] right-[5px] color-[#cccccc] cursor-pointer" data-id={comment.IdComment} onClick={editCommentHandler}>
																			<FontAwesomeIcon icon={faEdit} className="text-[#cccccc]" style={{color: isCommentHovered && isCommentHovered === comment.IdComment.toString() ? "#666" : ""}} />
																		</a>
																		<a className="absolute top-[20px] right-[7px] color-[#cccccc] cursor-pointer" data-id={comment.IdComment} onClick={deleteCommentModalHandler}>
																			<FontAwesomeIcon icon={faTrash} className="text-[#cccccc]" style={{color: isCommentHovered && isCommentHovered === comment.IdComment.toString() ? "#666" : ""}} />
																		</a>
																	</>
																)}
															</div>
														</div>
													</div>
												</>
											))}
										</div>
									</div>
								</ModalBody>
								<ModalFooter className="bg-[var(--modal-footer)] border-t border-[var(--border)] flex flex-col p-[15px] pb-0">
									<Textarea
										ref={commentRef}
										name="commentText"
										variant="bordered"
										placeholder="Enter Comment"
										value={commentValues.commentText}
										onChange={textAreaChangeHandler}
										disableAnimation
										disableAutosize
										radius="none"
										minRows={10}
										classNames={{
											base: "w-full min-h-[76px] mb-[4px] mt-[20px] bg-white border border-solid border-[var(--border)] rounded-[6px]",
											input: "resize-none text-[13px] text-[var(--text-input)] placeholder:text-[var(--placeholder)]",
											inputWrapper: "border-none data-[hover=true]:border-[var(--border)] group-data-[focus=true]:border-[var(--primary)]"
										}}
									/>
									<div className="flex justify-between pt-0 pb-4">
										<Button
											onClick={submitCommentHandler}
											className="rounded-[6px] bg-[var(--primary)] text-[#ffffff] text-center min-w-[92px] h-[26px] text-[10px] data-[hover=true]:bg-[var(--primary-hover)]"
										>
                                    SUBMIT
										</Button>
										<label>
											<Input
												id="fileInput"
												className="js-select-image hidden"
												multiple
												name="file"
												type="file"
												accept="image/jpeg, image/gif, image/png, image/bmp"
												onChange={handleUploadImage}
											/>
											{!commentValues.fileName && (
												<span
													className="rounded-[6px] bg-[#92a1c1] text-[#ffffff] text-center min-w-[92px] h-[26px] text-[10px] px-[16px] py-[7px] cursor-pointer hover:bg-[var(--primary)]"
													onClick={handleUploadImage}
												>
                                            ATTACH FILE
												</span>
											)}
										</label>
										{commentValues.fileName && (
											<span className="text-xs text-[#707070]">{commentValues.fileName}
												<FontAwesomeIcon
													icon={faClose}
													color="#707070"
													onClick={handleHideFileName}
													style={{
														fontSize: "14px", fontWeight: "700", cursor: "pointer"
													}}
												/>
											</span>
										)}
									</div>
								</ModalFooter>
							</div>
						</>
					)}
				</ModalContent>
			</AppModal>

			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={showCommentDeleteModal}
				onOpenChange={setCommentDeleteModal}
				onClose={closeDeleteCommentModal}
				baseClassName="w-[600px] max-w-[600px]"
			>
				<ModalContent>
					{onClose => (
						<>
							<ModalHeaderBar
								tone="destructive"
								icon={<FontAwesomeIcon icon={faFile} />}
								title="Delete Comment"
								onClose={onClose}
							/>
							<ConfirmBody message="Are you sure you want to delete this comment? This action cannot be reverted!" />
							<ConfirmFooter
								onNo={closeDeleteCommentModal}
								onYes={confirmToDeleteComment}
							/>
						</>
					)}
				</ModalContent>
			</AppModal>
		</>
	);
});

OpenCommentsChatModal.displayName = "OpenCommentsChatModal";

export default OpenCommentsChatModal;
