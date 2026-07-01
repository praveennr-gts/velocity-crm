"use client";

import {
	useCallback, useEffect, useRef
} from "react";
import { useAuth } from "@/store/crm-auth";
import {
	useAppDispatch, useAppSelector
} from "@/store/hooks";
import { brokerWebsiteActions } from "@/store/slices/BrokerWebsite/BrokerWebsiteState";
import { vWebsiteStudioApi } from "@/lib/crm/client";
import type { IHomePageTemplate } from "@/interfaces/components/BrokerWebsiteManagement/IHomePageTemplate";

// Map camelCase API response to PascalCase IHomePageTemplate shape.
function mapTemplate(raw: any): IHomePageTemplate {
	return {
		TemplateId: raw.templateId ?? 0,
		Title: raw.title ?? "",
		Colors: [raw.primaryColor ?? "", raw.secondaryColor ?? "", raw.tertiaryColor ?? "", raw.accentColor ?? ""],
		Fonts: { PrimaryFont: raw.primaryFont ?? "", SecondaryFont: raw.secondaryFont ?? "" },
		IsCurrentTemplate: raw.isCurrentTemplate ?? false,
		UserTheme: raw.userTheme ?? false,
		PreviewImage: raw.previewImage ?? "",
		Sections: raw.sections ?? "",
		Created: raw.dateCreated ?? "",
		Updated: raw.dateUpdated ?? "",
		Activated: raw.dateActivated ?? "",
		IdCategory: raw.idCategory,
		Category: raw.category,
	};
}

export function useBrokerWebsiteTemplates() {
	const user = useAuth(s => s.user);
	const dispatch = useAppDispatch();
	const templates = useAppSelector(s => s.brokerWebsite.templates);
	const templatesLoaded = useAppSelector(s => s.brokerWebsite.templatesLoaded);
	const fetchedRef = useRef(false);

	const fetchTemplates = useCallback(async () => {
		if (!user) {
			return;
		}
		try {
			const data = await vWebsiteStudioApi.getBrokerHomepageTemplates() as any;
			const raw: any[] = data?.data?.HomePageTemplates ?? data?.data?.homePageTemplates ?? [];
			dispatch(brokerWebsiteActions.setTemplates(raw.map(mapTemplate)));
		}
		catch (error) {
			console.error("Failed to fetch home page templates:", error);
		}
	}, [user, dispatch]);

	useEffect(() => {
		if (!user || fetchedRef.current) {
			return;
		}
		fetchedRef.current = true;
		fetchTemplates();
	}, [user, fetchTemplates]);

	return {
		templates, templatesLoaded, refetch: fetchTemplates
	};
}
