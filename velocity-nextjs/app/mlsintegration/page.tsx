import { Metadata } from "next";
import MlsIntegrationPage from "@/components/mlsintegration/MlsIntegrationPage";

export const metadata: Metadata = { title: "MLS Integration" };

export default function MlsIntegrationRoute() {
	return <MlsIntegrationPage />;
}
