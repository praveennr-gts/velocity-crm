"use client";

// ── Register form ────────────────────────────────────────────────────────────
// Fields adapted from the legacy CityHomes register screen: Name, Email, Phone
// (optional), Primary Service Area (autocomplete), Create Password, Confirm
// Password. Styled to match the sign-in form (NextUI bordered inputs, h-12
// submit). Validation is client-side only; the submit is STUBBED — there is no
// public registration endpoint yet (see TODO). On success it shows a
// confirmation state, mirroring the password-reset "check your email" pattern.

import React from "react";
import { Input } from "@nextui-org/input";
import { Button } from "@nextui-org/button";
import { EyeIcon, EyeSlashIcon } from "@heroicons/react/20/solid";
import ServiceAreaInput from "./ServiceAreaInput";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldErrors = Partial<Record<"name" | "email" | "serviceArea" | "password" | "confirm", string>>;

function RevealButton({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
	return (
		<button
			className="flex h-10 w-10 -mr-2 items-center justify-center rounded-full text-black/25 transition-colors hover:text-crm-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-crm-primary focus-visible:ring-offset-1"
			type="button"
			onClick={onToggle}
			aria-label={visible ? "Hide password" : "Show password"}
			aria-pressed={visible}
		>
			{visible ? <EyeIcon className="w-5 h-5" /> : <EyeSlashIcon className="w-5 h-5" />}
		</button>
	);
}

export default function RegisterForm({ onSwitchToLogin }: { onSwitchToLogin?: () => void }) {
	const [name, setName]               = React.useState("");
	const [email, setEmail]             = React.useState("");
	const [phone, setPhone]             = React.useState("");
	const [serviceArea, setServiceArea] = React.useState("");
	const [password, setPassword]       = React.useState("");
	const [confirm, setConfirm]         = React.useState("");

	const [showPw, setShowPw]           = React.useState(false);
	const [showConfirm, setShowConfirm] = React.useState(false);

	const [errors, setErrors]       = React.useState<FieldErrors>({});
	const [formError, setFormError] = React.useState<string | null>(null);
	const [submitted, setSubmitted] = React.useState(false);
	const [submitting, setSubmitting] = React.useState(false);

	// Clear a single field's error as the user corrects it.
	const clearFieldError = (field: keyof FieldErrors) =>
		setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));

	const validate = (): FieldErrors => {
		const next: FieldErrors = {};
		if (!name.trim()) next.name = "Please enter your name.";
		if (!email.trim()) next.email = "Please enter your email address.";
		else if (!EMAIL_RE.test(email.trim())) next.email = "Enter a valid email address.";
		if (!serviceArea.trim()) next.serviceArea = "Please enter your primary service area.";
		if (!password) next.password = "Create a password.";
		else if (password.length < 8) next.password = "Password must be at least 8 characters.";
		if (!confirm) next.confirm = "Please confirm your password.";
		else if (confirm !== password) next.confirm = "Passwords do not match.";
		return next;
	};

	const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const next = validate();
		setErrors(next);
		if (Object.keys(next).length > 0) {
			setFormError("Please fix the highlighted fields and try again.");
			return;
		}
		setFormError(null);
		setSubmitting(true);

		try {
			const res = await fetch("/dotnet-api/api/auth/register", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					name: name.trim(),
					email: email.trim(),
					phone: phone.trim() || null,
					serviceArea: serviceArea.trim(),
					password,
				}),
			});
			if (!res.ok) {
				// The backend responds 200 for valid input regardless of whether the
				// email already exists (no enumeration), so a non-OK here is only a
				// validation failure (400) or rate limit (429) — surface it.
				let msg = "Something went wrong. Please try again.";
				try { const data = await res.json(); if (data?.error) msg = data.error; } catch { /* non-JSON body */ }
				setFormError(msg);
				setSubmitting(false);
				return;
			}
			// 200 { message } — show the "check your email" confirmation.
			setSubmitted(true);
		} catch {
			setFormError("Couldn't reach the server. Please check your connection and try again.");
			setSubmitting(false);
		}
	};

	if (submitted) {
		return (
			<div className="w-full max-w-[400px] text-center">
				<h1 className="text-22 font-semibold text-crm-name">Check your email</h1>
				<p className="mt-2 text-14 text-crm-text">
					Thanks for signing up. We&apos;ve sent a verification link to{" "}
					<span className="font-semibold text-crm-name">{email.trim()}</span> to activate your account.
				</p>
				<Button radius="sm" variant="solid" color="primary" fullWidth className="mt-8 h-12" onPress={onSwitchToLogin}>
					Continue to sign in
				</Button>
			</div>
		);
	}

	return (
		<form onSubmit={handleSubmit} className="w-full max-w-[400px]" noValidate>
			<div className="mb-6">
				<h1 className="text-22 font-semibold text-crm-name">Create your free account</h1>
				<p className="mt-1 text-14 text-crm-text">Join the Velocity Marketing Suite in a couple of minutes.</p>
			</div>

			<div className="mb-4">
				<Input
					value={name}
					onValueChange={(v) => { setName(v); clearFieldError("name"); }}
					isInvalid={!!errors.name}
					errorMessage={errors.name}
					isRequired
					autoComplete="name"
					color="primary"
					variant="bordered"
					radius="sm"
					label="Name"
					name="name"
					placeholder="Your full name"
				/>
			</div>

			<div className="mb-4">
				<Input
					value={email}
					onValueChange={(v) => { setEmail(v); clearFieldError("email"); }}
					isInvalid={!!errors.email}
					errorMessage={errors.email}
					isRequired
					autoComplete="email"
					color="primary"
					variant="bordered"
					radius="sm"
					label="Email Address"
					name="email"
					type="email"
					placeholder="Used on your listings"
				/>
			</div>

			<div className="mb-4">
				<Input
					value={phone}
					onValueChange={setPhone}
					autoComplete="tel"
					color="primary"
					variant="bordered"
					radius="sm"
					label="Phone Number"
					name="phone"
					type="tel"
					placeholder="Optional"
				/>
			</div>

			<div className="mb-4">
				<ServiceAreaInput
					value={serviceArea}
					onValueChange={(v) => { setServiceArea(v); clearFieldError("serviceArea"); }}
					isInvalid={!!errors.serviceArea}
					errorMessage={errors.serviceArea}
				/>
			</div>

			<div className="mb-4">
				<Input
					value={password}
					onValueChange={(v) => { setPassword(v); clearFieldError("password"); }}
					isInvalid={!!errors.password}
					errorMessage={errors.password}
					isRequired
					autoComplete="new-password"
					color="primary"
					variant="bordered"
					radius="sm"
					label="Create Password"
					name="password"
					placeholder="At least 8 characters"
					type={showPw ? "text" : "password"}
					endContent={password ? <RevealButton visible={showPw} onToggle={() => setShowPw((v) => !v)} /> : undefined}
				/>
			</div>

			<div className="mb-5">
				<Input
					value={confirm}
					onValueChange={(v) => { setConfirm(v); clearFieldError("confirm"); }}
					isInvalid={!!errors.confirm}
					errorMessage={errors.confirm}
					isRequired
					autoComplete="new-password"
					color="primary"
					variant="bordered"
					radius="sm"
					label="Confirm Password"
					name="confirmPassword"
					placeholder="Re-enter your password"
					type={showConfirm ? "text" : "password"}
					endContent={confirm ? <RevealButton visible={showConfirm} onToggle={() => setShowConfirm((v) => !v)} /> : undefined}
				/>
			</div>

			<Button radius="sm" type="submit" variant="solid" color="primary" fullWidth className="h-12" isLoading={submitting}>
				{submitting ? "Creating account…" : "Sign Up"}
			</Button>
			{/* Form-level live region for the summary message; per-field errors render inline above. */}
			<p role="alert" aria-live="assertive" className="min-h-[20px] mt-3 text-crm-danger text-13 text-center">
				{formError}
			</p>
		</form>
	);
}
