import { Suspense } from "react";
import VerifyEmail from "@/components/auth/VerifyEmail";

// useSearchParams() (in VerifyEmail) must sit under a Suspense boundary, else the
// whole route opts into client rendering and `next build` errors on prerender.
export default function VerifyEmailPage() {
	return (
		<Suspense>
			<VerifyEmail />
		</Suspense>
	);
}
