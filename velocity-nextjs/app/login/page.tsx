"use client";

import React, { useRef } from "react";
import { Input } from "@nextui-org/input";
import { Button } from "@nextui-org/button";
import { signIn } from "next-auth/react";
import { EyeIcon, EyeSlashIcon } from "@heroicons/react/20/solid";
import { useRouter } from "next/navigation";

export default function LoginPage() {
	const emailRef      = useRef<HTMLInputElement>(null);
	const passwordRef   = useRef<HTMLInputElement>(null);
	const resetEmailRef = useRef<HTMLInputElement>(null);
	const formRef       = useRef<HTMLFormElement>(null);

	const [loading, setLoading]           = React.useState(false);
	const [isVisible, setIsVisible]       = React.useState(false);
	const [hasPassword, setHasPassword]   = React.useState(false);
	const [error, setError]               = React.useState<string | null>(null);
	const [view, setView]                 = React.useState<"signin" | "reset">("signin");
	const [resetSent, setResetSent]       = React.useState(false);
	const [resetPrefill, setResetPrefill] = React.useState("");
	const router = useRouter();
	const year = new Date().getFullYear();

	const toggleVisibility = () => setIsVisible((v) => !v);
	const clearError = () => setError((e) => (e ? null : e));

	// Reveal toggle is shown only once there's something to reveal; clearing the
	// field hides it again and resets the reveal state so it starts masked.
	const onPasswordChange = (value: string) => {
		clearError();
		setHasPassword(value.length > 0);
		if (value.length === 0) setIsVisible(false);
	};

	// Toggle between the sign-in form and the password-reset form. Carry over
	// whatever the user already typed in the email field so they don't retype it.
	const showReset = () => {
		setResetPrefill(emailRef.current?.value ?? "");
		setError(null);
		setResetSent(false);
		setHasPassword(false);
		setIsVisible(false);
		setView("reset");
	};
	const showSignin = () => {
		setError(null);
		setResetSent(false);
		setHasPassword(false);
		setIsVisible(false);
		setView("signin");
	};

	// Resolve the post-login redirect target safely: only honor a same-origin,
	// path-only callback (middleware only ever writes one of those). Anything
	// external, protocol-relative, or malformed falls back to /dashboard — this
	// closes the open-redirect a raw decodeURIComponent + router.push would allow,
	// and the try/catch guards against a URIError from a bad percent-sequence.
	const resolveCallback = () => {
		const cb = new URLSearchParams(window.location.search).get("callback");
		if (!cb) return "/dashboard";
		try {
			const url = new URL(decodeURIComponent(cb), window.location.origin);
			if (url.origin === window.location.origin) return url.pathname + url.search + url.hash;
		} catch {
			/* malformed callback — fall through to the default */
		}
		return "/dashboard";
	};

	const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setError(null);

		const email    = emailRef.current?.value?.trim() ?? "";
		const password = passwordRef.current?.value ?? "";
		if (!email || !password) {
			setError("Please enter your email and password.");
			return;
		}

		setLoading(true);
		const res = await signIn("credentials", { username: email, password, redirect: false });

		if (res?.error) {
			setError("Invalid email or password. Please try again.");
			setLoading(false);
			return;
		}

		formRef.current?.reset();
		router.push(resolveCallback());
		router.refresh();
	};

	const handleReset = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setError(null);

		const email = resetEmailRef.current?.value?.trim() ?? "";
		if (!email) {
			setError("Please enter your email.");
			return;
		}

		setLoading(true);
		// TODO: call the real reset endpoint once the backend exposes one, e.g.
		//   await fetch("/api/auth/forgot-password", { method: "POST", body: ... })
		// Acknowledge without revealing whether the account exists (no enumeration).
		setResetSent(true);
		setLoading(false);
	};

	return (
		<>
			<div className="flex flex-col md:flex-row h-full w-full overflow-hidden">
				{/* ── Brand panel ──────────────────────────────────────────────
				    Dark surface (brand-dark token + a primary-tinted glow) carrying
				    the white Gabriels wordmark — same treatment as the app TopNav,
				    where the white logo is designed to sit on dark. Full-width top
				    band on mobile, ~42% side panel on desktop. */}
				<div
					className="relative flex flex-col items-center justify-center w-full md:w-[42%] shrink-0 px-8 py-10 md:py-0"
					style={{
						background:
							"radial-gradient(120% 120% at 38% 28%, rgba(var(--primary-rgb),.30) 0%, rgba(var(--primary-rgb),0) 52%)," +
							"radial-gradient(90% 90% at 85% 92%, rgba(var(--primary-rgb),.12) 0%, rgba(var(--primary-rgb),0) 60%)," +
							"var(--brand-dark)",
					}}
				>
					<div className="flex flex-col items-center text-center">
						<img
							src="/gabriels_logowhite.png"
							alt="Gabriels Digital Marketing Suite"
							width={757}
							height={157}
							className="h-[52px] md:h-16 w-auto max-w-full"
						/>
					</div>
				</div>

				{/* ── Form panel ───────────────────────────────────────────────── */}
				<div className="flex flex-1 flex-col bg-white px-6">
					<div className="flex flex-1 flex-col items-center justify-center py-10">
						{view === "signin" ? (
							<form onSubmit={handleLogin} className="w-full max-w-[400px]" ref={formRef} noValidate>
								<div className="mb-8">
									<h1 className="text-22 font-semibold text-crm-name">Welcome back</h1>
									<p className="mt-1 text-14 text-crm-text">Sign in to your account to continue.</p>
								</div>
								<div className="mb-4">
									<Input
										ref={emailRef}
										isClearable
										isInvalid={!!error}
										onValueChange={clearError}
										autoComplete="username"
										color="primary"
										variant="bordered"
										radius="sm"
										label="Email"
										name="username"
										placeholder="Enter your email"
										type="email"
									/>
								</div>
								<div className="mb-2">
									<Input
										ref={passwordRef}
										isInvalid={!!error}
										onValueChange={onPasswordChange}
										autoComplete="current-password"
										color="primary"
										variant="bordered"
										radius="sm"
										label="Password"
										name="password"
										placeholder="Enter your password"
										endContent={
											hasPassword ? (
												<button
													className="flex h-10 w-10 -mr-2 items-center justify-center rounded-full text-black/25 transition-colors hover:text-crm-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-crm-primary focus-visible:ring-offset-1"
													type="button"
													onClick={toggleVisibility}
													aria-label={isVisible ? "Hide password" : "Show password"}
													aria-pressed={isVisible}
												>
													{isVisible ? <EyeIcon className="w-5 h-5" /> : <EyeSlashIcon className="w-5 h-5" />}
												</button>
											) : undefined
										}
										type={isVisible ? "text" : "password"}
									/>
								</div>
								<div className="flex justify-end mb-5">
									<button type="button" onClick={showReset} className="text-13 text-crm-sub transition-colors hover:text-crm-primary">
										Forgot password?
									</button>
								</div>
								<Button radius="sm" type="submit" variant="solid" color="primary" fullWidth className="h-12" isLoading={loading}>
									{loading ? "Signing in…" : "Sign In"}
								</Button>
								{/* Always-mounted live region: screen readers announce the failure
								    on insert, and the reserved min-height prevents layout shift. */}
								<p role="alert" aria-live="assertive" className="min-h-[20px] mt-3 text-crm-danger text-13 text-center">
									{error}
								</p>
							</form>
						) : resetSent ? (
							<div className="w-full max-w-[400px] text-center">
								<h1 className="text-22 font-semibold text-crm-name">Check your email</h1>
								<p className="mt-2 text-14 text-crm-text">
									If an account exists for that address, we&apos;ve sent password reset instructions.
								</p>
								<Button radius="sm" variant="solid" color="primary" fullWidth className="mt-8 h-12" onPress={showSignin}>
									Back to sign in
								</Button>
							</div>
						) : (
							<form onSubmit={handleReset} className="w-full max-w-[400px]" noValidate>
								<div className="mb-8">
									<h1 className="text-22 font-semibold text-crm-name">Reset your password</h1>
									<p className="mt-1 text-14 text-crm-text">Enter your email and we&apos;ll send you reset instructions.</p>
								</div>
								<div className="mb-4">
									<Input
										ref={resetEmailRef}
										defaultValue={resetPrefill}
										isClearable
										isInvalid={!!error}
										onValueChange={clearError}
										autoComplete="username"
										color="primary"
										variant="bordered"
										radius="sm"
										label="Email"
										name="resetEmail"
										placeholder="Enter your email"
										type="email"
									/>
								</div>
								<Button radius="sm" type="submit" variant="solid" color="primary" fullWidth className="h-12" isLoading={loading}>
									{loading ? "Sending…" : "Send reset link"}
								</Button>
								<p role="alert" aria-live="assertive" className="min-h-[20px] mt-3 text-crm-danger text-13 text-center">
									{error}
								</p>
								<div className="text-center">
									<button type="button" onClick={showSignin} className="text-13 text-crm-sub transition-colors hover:text-crm-primary">
										← Back to sign in
									</button>
								</div>
							</form>
						)}
					</div>
					{/* Slim footer — fills the empty base of the panel and adds trust.
					    Terms is a real public route; Privacy/Support are placeholders. */}
					<footer className="pb-6 text-center text-12 text-crm-sub">
						<nav className="flex items-center justify-center gap-3">
							<a href="/Terms-and-Conditions" className="transition-colors hover:text-crm-primary">Terms</a>
							<span aria-hidden>·</span>
							<a href="/Terms-and-Conditions" className="transition-colors hover:text-crm-primary">Privacy</a>
							<span aria-hidden>·</span>
							<a href="mailto:support@gabrielstech.com" className="transition-colors hover:text-crm-primary">Support</a>
						</nav>
						<p className="mt-2">© {year} Gabriels Technology Solutions</p>
					</footer>
				</div>
			</div>
			{/* Cross-dissolve receiver: covered in brand dark on first paint, fades
			    away on mount via a pure-CSS animation (continues the logout overlay).
			    CSS forwards-fill means it lands revealed even if the tab was hidden. */}
			<div aria-hidden className="vel-login-reveal" style={{ position: "fixed", inset: 0, zIndex: 60, background: "var(--brand-dark)", pointerEvents: "none" }} />
		</>
	);
}
