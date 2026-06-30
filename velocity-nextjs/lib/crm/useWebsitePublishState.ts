import { useState, useEffect } from "react";
import { vWebsiteStudioApi, BrokerPublishStatus } from "@/lib/crm/client";

interface WebsitePublishState extends BrokerPublishStatus {
  loading: boolean;
  error: string | null;
}

const DEFAULT: WebsitePublishState = {
  publishEnabled:  false,
  purchaseEnabled: false,
  launchEnabled:   false,
  lastPublishDate: null,
  lastLaunchDate:  null,
  loading:         true,
  error:           null,
};

export function useWebsitePublishState(): WebsitePublishState {
  const [state, setState] = useState<WebsitePublishState>(DEFAULT);

  useEffect(() => {
    let cancelled = false;
    vWebsiteStudioApi.getBrokerPublishStatus()
      .then((res) => {
        if (!cancelled) setState({ ...res.data, loading: false, error: null });
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setState((s) => ({
            ...s,
            loading: false,
            error: err instanceof Error ? err.message : "Failed to load publish status",
          }));
      });
    return () => { cancelled = true; };
  }, []);

  return state;
}
