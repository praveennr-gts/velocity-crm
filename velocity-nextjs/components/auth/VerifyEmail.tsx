"use client";

// ── Email verification ───────────────────────────────────────────────────────
// Landing page for the verification link emailed after registration:
// /verify-email?token=<token>. On mount it POSTs the token to the backend and
// shows the outcome. Anonymous — no auth required. Uses the shared <AuthShell>
// so it matches the login/register screens.

import React from "react";
import { useSearchParams } from "next/navigation";
import AuthShell from "./AuthShell";
import { VSpinner } from "@/components/ui";

type Status = "verifying" | "success" | "error";

export default function VerifyEmail() {
	const token = useSearchParams().get("token");
	const [status, setStatus] = React.useState<Status>("verifying");
	const [resent, setResent] = React.useState(false);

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
				// 204 = verified; 400/401 = invalid or expired token.
				if (!cancelled) setStatus(res.ok ? "success" : "error");
			} catch {
				if (!cancelled) setStatus("error");
			}
		})();
		return () => { cancelled = true; };
	}, [token]);

	// Resend stub — a real implementation needs an email + a resend endpoint
	// (e.g. POST /api/auth/resend-verification). For now acknowledge generically
	// without revealing whether the account exists.
	const handleResend = () => setResent(true);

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
						<p className="mt-2 text-14 text-crm-text">Your account is active and ready to use.</p>
						<a
							href="/login"
							className="mt-8 inline-flex h-12 w-full items-center justify-center rounded-lg bg-crm-primary text-14 font-semibold text-white transition-colors hover:bg-crm-primary-h"
						>
							Sign in →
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
							<button
								type="button"
								onClick={handleResend}
								className="mt-8 inline-flex h-12 w-full items-center justify-center rounded-lg bg-crm-primary text-14 font-semibold text-white transition-colors hover:bg-crm-primary-h"
							>
								Resend verification email
							</button>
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
