import {
	createSlice, PayloadAction
} from "@reduxjs/toolkit";
import { IHomePageTemplate } from "@/interfaces/components/BrokerWebsiteManagement/IHomePageTemplate";
import { IFontOption } from "@/interfaces/components/BrokerWebsiteManagement/IStyleGuide";
import { ICarouselSlide } from "@/interfaces/components/BrokerWebsiteManagement/ICarouselSlide";

export interface ILivePreviewCSS {
	colors: string[] | null;
	primaryFont: string | null;
	secondaryFont: string | null;
}

export interface IBrokerWebsiteState {
	templates: IHomePageTemplate[];
	templatesLoaded: boolean;
	fonts: IFontOption[];
	fontsLoaded: boolean;
	styleSection: Record<string, string> | null;
	styleSectionLoaded: boolean;
	previewVersion: number;
	livePreviewCSS: ILivePreviewCSS | null;
	livePageStyle: Record<string, string> | null;
	activePageType: string;
	previewOverrideTemplate: IHomePageTemplate | null;
	brokerSlides: ICarouselSlide[];
	brokerSlidesLoaded: boolean;
	hoveredStyleKey: string | null;
}

const initialState: IBrokerWebsiteState = {
	templates: [],
	templatesLoaded: false,
	fonts: [],
	fontsLoaded: false,
	styleSection: null,
	styleSectionLoaded: false,
	previewVersion: 0,
	livePreviewCSS: null,
	livePageStyle: null,
	activePageType: "homepage",
	previewOverrideTemplate: null,
	brokerSlides: [],
	brokerSlidesLoaded: false,
	hoveredStyleKey: null
};

const brokerWebsiteSlice = createSlice({
	name: "brokerWebsite",
	initialState,
	reducers: {
		setTemplates(state, action: PayloadAction<IHomePageTemplate[]>) {
			state.templates = action.payload;
			state.templatesLoaded = true;
		},

		upsertTemplate(state, action: PayloadAction<IHomePageTemplate>) {
			const incoming = action.payload;
			const idx = state.templates.findIndex(t => t.TemplateId === incoming.TemplateId);
			if (idx >= 0) {
				state.templates[idx] = incoming;
			}
			else {
				state.templates.push(incoming);
			}
		},

		removeTemplate(state, action: PayloadAction<number>) {
			state.templates = state.templates.filter(t => t.TemplateId !== action.payload);
		},

		setActiveTemplate(state, action: PayloadAction<number>) {
			const targetId = action.payload;
			state.templates = state.templates.map((t) => {
				return {
					...t,
					IsCurrentTemplate: t.TemplateId === targetId && t.UserTheme === true
				};
			});
		},

		setFonts(state, action: PayloadAction<IFontOption[]>) {
			state.fonts = action.payload;
			state.fontsLoaded = true;
		},

		setStyleSection(state, action: PayloadAction<Record<string, string> | null>) {
			state.styleSection = action.payload;
			state.styleSectionLoaded = true;
		},

		bumpPreviewVersion(state) {
			state.previewVersion += 1;
		},

		setLivePreviewCSS(state, action: PayloadAction<Partial<ILivePreviewCSS>>) {
			const current = state.livePreviewCSS ?? {
				colors: null, primaryFont: null, secondaryFont: null
			};
			state.livePreviewCSS = {
				...current, ...action.payload
			};
		},

		clearLivePreviewCSS(state) {
			state.livePreviewCSS = null;
		},

		setLivePageStyle(state, action: PayloadAction<Record<string, string>>) {
			state.livePageStyle = action.payload;
		},

		clearLivePageStyle(state) {
			state.livePageStyle = null;
		},

		setHoveredStyleKey(state, action: PayloadAction<string | null>) {
			state.hoveredStyleKey = action.payload;
		},

		setActivePageType(state, action: PayloadAction<string>) {
			state.activePageType = action.payload;
		},

		setPreviewOverrideTemplate(state, action: PayloadAction<IHomePageTemplate | null>) {
			state.previewOverrideTemplate = action.payload;
		},

		setBrokerSlides(state, action: PayloadAction<ICarouselSlide[]>) {
			state.brokerSlides = action.payload;
			state.brokerSlidesLoaded = true;
		},

		resetBrokerWebsiteState() {
			return initialState;
		}
	}
});

export const brokerWebsiteActions = brokerWebsiteSlice.actions;
export default brokerWebsiteSlice.reducer;
