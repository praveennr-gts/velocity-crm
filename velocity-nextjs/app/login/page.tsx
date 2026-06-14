"use client";

import React, { useRef } from "react";
import { Input } from "@nextui-org/input";
import { Button } from "@nextui-org/button";
import { Spinner } from "@nextui-org/react";
import { Image } from "@nextui-org/image";
import { signIn } from "next-auth/react";
import { EyeIcon, EyeSlashIcon } from "@heroicons/react/20/solid";
import { useRouter } from "next/navigation";
import NextImage from "next/image";
import imageProxyLoader from "@/src/utils/imageLoader";

export default function LoginPage() {
	const emailRef    = useRef<HTMLInputElement>(null);
	const passwordRef = useRef<HTMLInputElement>(null);
	const formRef     = useRef<HTMLFormElement>(null);

	const [loading, setLoading]     = React.useState(false);
	const [isVisible, setIsVisible] = React.useState(false);
	const [error, setError]         = React.useState<string | null>(null);
	const router = useRouter();

	const toggleVisibility = () => setIsVisible(!isVisible);

	const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setLoading(true);
		setError(null);

		const res = await signIn("credentials", {
			username: emailRef.current?.value,
			password: passwordRef.current?.value,
			redirect: false,
		});

		if (res?.error) {
			setError("Invalid email or password. Please try again.");
			setLoading(false);
		} else {
			formRef.current?.reset();
			const callback = new URLSearchParams(window.location.search).get("callback");
			router.push(callback ? decodeURIComponent(callback) : "/dashboard");
			router.refresh();
		}
	};

	return (
		<>
			<NextImage
				loader={imageProxyLoader}
				unoptimized
				alt="Velocity"
				width={500}
				height={500}
				src="https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/Homes.NYC/login-background.png"
				className="absolute inset-0 w-full h-full z-0"
			/>
			<div className="flex flex-col items-center justify-center w-full backdrop-blur-sm bg-white/10 h-full">
				<form onSubmit={handleLogin} className="p-4 bg-content1 rounded w-auto md:w-full md:max-w-[500px] mx-4 shadow-xl" ref={formRef}>
					<div className="py-4">
						<h1 className="text-2xl font-semibold text-center">Welcome to Velocity</h1>
					</div>
					{loading && (
						<div className="flex justify-center mb-4">
							<Spinner color="primary" size="lg" />
						</div>
					)}
					<div className="p-2">
						<div className="flex w-full flex-wrap md:flex-nowrap gap-4 mb-3">
							<Input ref={emailRef} isClearable label="Email" name="username" placeholder="Enter your email" type="email" />
						</div>
						<div className="flex w-full flex-wrap md:flex-nowrap gap-4 mb-3">
							<Input
								ref={passwordRef}
								label="Password"
								name="Password"
								placeholder="Enter your password"
								endContent={
									<button className="focus:outline-none" type="button" onClick={toggleVisibility} aria-label="toggle password visibility">
										{isVisible ? <EyeIcon className="w-4 h-4 text-black/40" /> : <EyeSlashIcon className="w-4 h-4 text-black/40" />}
									</button>
								}
								type={isVisible ? "text" : "password"}
							/>
						</div>
						<div className="flex w-full my-8">
							<Button className="bg-DarkNavyBlue" radius="full" type="submit" variant="solid" color="primary" fullWidth disabled={loading}>
								{loading ? "Signing in…" : "Sign In"}
							</Button>
						</div>
						<div className="flex w-full my-4 items-center bg-white p-2 rounded">
							<Image alt="Velocity" className="mx-auto" height={30} radius="none" removeWrapper
								src="https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/logos/custom/CityHomes/Logo-Velocity.svg"
								width={150}
							/>
						</div>
						{error && <p className="text-red-500 text-sm text-center mt-2">{error}</p>}
					</div>
				</form>
			</div>
			{/* Cross-dissolve receiver: covered in brand dark on first paint, fades
			    away on mount via a pure-CSS animation (continues the logout overlay).
			    CSS forwards-fill means it lands revealed even if the tab was hidden. */}
			<div aria-hidden className="vel-login-reveal" style={{ position: "fixed", inset: 0, zIndex: 60, background: "#0f1720", pointerEvents: "none" }} />
		</>
	);
}
