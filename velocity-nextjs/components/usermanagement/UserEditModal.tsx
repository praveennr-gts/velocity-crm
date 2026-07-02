"use client";
// Edit a single org user — profile fields (PATCH /api/users/:id) and role
// (PATCH /api/users/:id/role). Both are admin-gated server-side. The role
// control is disabled when editing yourself: the backend requires a token
// reissue after a role change, which we can't perform for the current session
// here, and self-demotion is almost never intended.

import { useState } from "react";
import { ModalContent, ModalBody, Select, SelectItem, Tooltip } from "@nextui-org/react";
import {
	AppModal, ModalHeaderBar, ModalSaveFooter, Field,
	MODAL_BODY, MODAL_INPUT, MODAL_SELECT,
} from "@/components/ui/modal";
import { Ic } from "@/components/crm/Ic";
import { vUsersApi, type OrgUser, type UserRole } from "@/lib/crm/client";

const ROLES: UserRole[] = ["owner", "admin", "manager", "agent"];
const ROLE_LABELS: Record<UserRole, string> = { owner: "Owner", admin: "Admin", manager: "Manager", agent: "Agent" };

export default function UserEditModal({
	user, isSelf, onClose, onSaved,
}: {
	user: OrgUser;
	isSelf: boolean;
	onClose: () => void;
	onSaved: (msg: string) => void;
}) {
	const [firstName, setFirstName]   = useState(user.firstName ?? "");
	const [lastName, setLastName]     = useState(user.lastName ?? "");
	const [phone, setPhone]           = useState(user.phone ?? "");
	const [agentTitle, setAgentTitle] = useState(user.agentTitle ?? "");
	const [role, setRole]             = useState<UserRole>(user.role);
	const [saving, setSaving]         = useState(false);
	const [err, setErr]               = useState<string | null>(null);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		setErr(null);
		setSaving(true);

		// Trim BOTH sides so a server value with stray whitespace doesn't force a
		// no-op PATCH every save.
		const profileChanged =
			firstName.trim()  !== (user.firstName  ?? "").trim() ||
			lastName.trim()   !== (user.lastName   ?? "").trim() ||
			phone.trim()      !== (user.phone      ?? "").trim() ||
			agentTitle.trim() !== (user.agentTitle ?? "").trim();
		const roleChanged = !isSelf && role !== user.role;

		// Track the profile write separately: if it commits and the role PATCH then
		// fails, tell the user the profile WAS saved — so a retry isn't read as a
		// total failure and doesn't re-send an already-applied profile change.
		let profileSaved = false;
		try {
			if (profileChanged) {
				await vUsersApi.updateProfile(user.id, {
					firstName:  firstName.trim()  || null,
					lastName:   lastName.trim()   || null,
					phone:      phone.trim()      || null,
					agentTitle: agentTitle.trim() || null,
				});
				profileSaved = true;
			}
			if (roleChanged) await vUsersApi.updateRole(user.id, role);

			onSaved(profileChanged || roleChanged ? "User updated" : "No changes made");
		} catch (e2) {
			const prefix = profileSaved ? "Profile saved — " : "";
			setErr(prefix + (e2 instanceof Error ? e2.message : "Save failed"));
			setSaving(false);
		}
	}

	return (
		<AppModal isOpen onOpenChange={o => { if (!o) onClose(); }} baseClassName="max-w-[440px]">
			<ModalContent>
				{close => (
					<>
						<ModalHeaderBar
							icon={<Ic name="User" size={15} />}
							title="Edit User"
							subtitle={user.email ?? undefined}
							onClose={close}
						/>
						<ModalBody className={MODAL_BODY}>
							<form id="userEditForm" onSubmit={submit} className="flex flex-col gap-[var(--modal-field-gap)]">
								<div className="grid grid-cols-2 gap-[var(--modal-gap)]">
									<Field label="First name">
										<input className={MODAL_INPUT} value={firstName} onChange={e => setFirstName(e.target.value)} />
									</Field>
									<Field label="Last name">
										<input className={MODAL_INPUT} value={lastName} onChange={e => setLastName(e.target.value)} />
									</Field>
								</div>
								<Field label="Phone">
									<input className={MODAL_INPUT} value={phone} onChange={e => setPhone(e.target.value)} />
								</Field>
								<Field label="Title">
									<input className={MODAL_INPUT} value={agentTitle} onChange={e => setAgentTitle(e.target.value)} />
								</Field>
								<Field label="Role">
									<Tooltip content="You can't change your own role" isDisabled={!isSelf} size="sm">
										{/* span keeps the tooltip anchored while the select is disabled */}
										<span>
											<Select
												aria-label="Role"
												selectedKeys={[role]}
												isDisabled={isSelf}
												disallowEmptySelection
												onChange={e => e.target.value && setRole(e.target.value as UserRole)}
												classNames={MODAL_SELECT}
											>
												{ROLES.map(r => <SelectItem key={r}>{ROLE_LABELS[r]}</SelectItem>)}
											</Select>
										</span>
									</Tooltip>
								</Field>
								{err && <div className="text-[12px] text-[var(--danger)]">{err}</div>}
							</form>
						</ModalBody>
						<ModalSaveFooter formId="userEditForm" isDisabled={saving} />
					</>
				)}
			</ModalContent>
		</AppModal>
	);
}
