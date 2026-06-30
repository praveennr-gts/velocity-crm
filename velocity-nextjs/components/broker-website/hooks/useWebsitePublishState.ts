"use client";

import {
	useCallback, useEffect, useRef, useState
} from "react";
import { vWebsiteStudioApi } from "@/lib/crm/client";

export interface WebsitePublishState {
	publishEnabled: boolean | null;
	purchaseEnabled: boolean | null;
	launchEnabled: boolean | null;
	lastPublishDate: string | null;
	loaded: boolean;
}

const INITIAL: WebsitePublishState = {
	publishEnabled: null,
	purchaseEnabled: null,
	launchEnabled: null,
	lastPublishDate: null,
	loaded: false
};

export function useWebsitePublishState() {
	const [state, setState] = useState<WebsitePublishState>(INITIAL);
	const fetchedRef = useRef(false);

	const refetch = useCallback(async () => {
		try {
			const data = await vWebsiteStudioApi.getBrokerPublishStatus();
			setState({
				publishEnabled: data.data.publishEnabled ?? null,
				purchaseEnabled: data.data.purchaseEnabled ?? null,
				launchEnabled: data.data.launchEnabled ?? null,
				lastPublishDate: data.data.lastPublishDate ?? null,
				loaded: true
			});
		}
		catch {
			setState(prev => ({
				...prev, loaded: true
			}));
		}
	}, []);

	useEffect(() => {
		if (fetchedRef.current) {
			return;
		}
		fetchedRef.current = true;
		refetch();
	}, [refetch]);

	return {
		...state, refetch
	};
}
