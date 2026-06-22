"use client";

// ── Email verification ───────────────────────────────────────────────────────
// Landing page for the verification link emailed after registration:
// /verify-email?token=<token>. On mount it POSTs the token to the backend and
// shows the outcome. Anonymous — no auth required. Uses the shared <AuthShell>
// so it matches the login/register screens.

import React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Input } from "@nextui-org/input";
import { Button } from "@nextui-org/button";
import AuthShell from "./AuthShell";
import { VSpinner } from "@/components/ui";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// On success we show the confirmation briefly, then send the user to /login. The
// pause lets them read it (and screen readers announce it) before navigating away.
const REDIRECT_DELAY_MS = 3000;

type Status = "verifying" | "success" | "error";

export default function VerifyEmail() {
	const router = useRouter();
	const token = useSearchParams().get("token");
	const [status, setStatus] = React.useState<Status>("verifying");
	const [resent, setResent] = React.useState(false);
	const [resendEmail, setResendEmail] = React.useState("");
	const [resending, setResending]     = React.useState(false);
	const [resendError, setResendError] = React.useState<string | null>(null);

	React.useEffect(() => {
		let cancelled = false;
		(async () => {
			if (!token) { setStatus("error"); return; }
			try {
				const res = await fetch("/dotnet-api/api/auth/verify-email", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ token }),
				});
				// 200 = verified; 400 = invalid or expired token (res.ok also covers 204).
				if (!cancelled) setStatus(res.ok ? "success" : "error");
			} catch {
				if (!cancelled) setStatus("error");
			}
		})();
		return () => { cancelled = true; };
	}, [token]);

	// Once verified, give the user a moment to read the confirmation, then redirect to
	// the login page. replace() (not push) so the back button doesn't return them to
	// this consumed-token page — the token is single-use and already spent.
	React.useEffect(() => {
		if (status !== "success") return;
		const t = setTimeout(() => router.replace("/login"), REDIRECT_DELAY_MS);
		return () => clearTimeout(t);
	}, [status, router]);

	// The invalid/expired-token page only carries the token, not the email, so the
	// user re-enters their address. The endpoint responds 200 regardless of whether
	// the account exists (no enumeration), so the confirmation below is accurate
	// either way — and we still show it even if the request errors out.
	const handleResend = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const email = resendEmail.trim();
		if (!email || !EMAIL_RE.test(email)) {
			setResendError("Please enter a valid email address.");
			return;
		}
		setResendError(null);
		setResending(true);
		try {
			await fetch("/dotnet-api/api/auth/resend-verification", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ email }),
			});
		} catch {
			/* swallow — show the generic confirmation regardless (no enumeration) */
		}
		setResent(true);
		setResending(false);
	};

	return (
		<AuthShell>
			<div
				role="status"
				aria-live="polite"
				className="w-full max-w-[420px] overflow-hidden rounded-xl bg-white px-8 py-10 text-center shadow-crm-modal"
			>
				{status === "verifying" && (
					<div className="flex flex-col items-center">
						<VSpinner size={28} />
						<p className="mt-4 text-14 text-crm-text">Verifying your email…</p>
					</div>
				)}

				{status === "success" && (
					<>
						<h1 className="text-22 font-semibold text-crm-name">Email verified</h1>
						<p className="mt-2 text-14 text-crm-text">Your account is active. Taking you to sign in…</p>
						<a
							href="/login"
							className="mt-8 inline-flex h-12 w-full items-center justify-center rounded-lg bg-crm-primary text-14 font-semibold text-white transition-colors hover:bg-crm-primary-h"
						>
							Sign in now →
						</a>
					</>
				)}

				{status === "error" && (
					<>
						<h1 className="text-22 font-semibold text-crm-name">This link is invalid or has expired</h1>
						<p className="mt-2 text-14 text-crm-text">Request a new verification link to activate your account.</p>
						{resent ? (
							<p className="mt-8 text-13 text-crm-sub">
								If an account exists for that address, a new verification link is on its way.
							</p>
						) : (
							<form onSubmit={handleResend} className="mt-6 text-left" noValidate>
								<Input
									value={resendEmail}
									onValueChange={(v) => { setResendEmail(v); setResendError(null); }}
									isInvalid={!!resendError}
									errorMessage={resendError}
									autoComplete="email"
									color="primary"
									variant="bordered"
									radius="sm"
									label="Email"
									name="email"
									type="email"
									placeholder="Enter your email"
								/>
								<Button radius="sm" type="submit" variant="solid" color="primary" fullWidth className="mt-4 h-12" isLoading={resending}>
									{resending ? "Sending…" : "Resend verification email"}
								</Button>
							</form>
						)}
						<a href="/login" className="mt-4 inline-block text-13 text-crm-sub transition-colors hover:text-crm-primary">
							Back to sign in
						</a>
					</>
				)}
			</div>
		</AuthShell>
	);
}
