type HPCarouselProperties = {
    internalLayout: string;
    layout: string;
    LPSWPlaceholder: string;
    useParallax: string;
    spaceBetweenSlides: string;
    showLPSW: string;
    showLSPW: string;
    showSlideInfo: string;
    showPrice: string;
    showBedrooms: string;
    showBathrooms: string;
    showSqft: string;
    showAddress: string;
};

type HPCarouselStyles = {
    lpswInputBgColor: string;
    lpswInputBorder: string;
    containerHeight: string;
    carouselHeight?: string;
};

export type HPCarouselProps = {
    properties: HPCarouselProperties;
    styles: HPCarouselStyles;
};

export type HPCarouselModule = {
    uuid: string;
    moduleName: "homepageimagecarousel";
    props: HPCarouselProps;
};
