export const customVariablesCSS = `
	.m-custom-html-container { 
		position: relative;
	}

	.js-edit-tools {
		opacity: 0;
		position: absolute;
		z-index: 9999;
		top: 0px;
		right: 0px;
		bottom: 0px;
		left: 0px;
		background: rgba(0,0,0,.5);
		color: rgba(255, 255, 255, .7);
		cursor: pointer;
		transition: opacity .25s;
	}

	.m-custom-html-container:hover .js-edit-tools,
	.modulePreview:hover .js-edit-tools,
	footer:hover .js-edit-tools {
		opacity: 1;
	}

	.modulePreview.is-editing .js-edit-tools,
	.preview-mobile .modulePreview .js-edit-tools,
	.preview-desktop .modulePreview .js-edit-tools {
		display: none !important;
	}

	.modulePreview:not(.s-header-module), footer {
		position: relative;
	}

	.middle-icon {
		text-align: center;
		font-size: 13px;
		text-transform: uppercase;
		font-weight: 700;
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate3d(-50%, -50%, 0);
	}

	.middle-icon > div {
		padding-top: 5px;
		padding-right: 5px;
	}

	.s-header-module + .modulePreview {
		z-index: 1;
	}

	body > div:not(.modulePreview) {
		user-select: none;
		pointer-events: none;
	} 

	/* Scrollbar */

	::-webkit-scrollbar { 
		width: 28px; 
	}

	::-webkit-scrollbar-track {
		background: #262626;
	}

	::-webkit-scrollbar-thumb {
		background: #404040;
	}

	::-webkit-scrollbar-thumb:hover {
		background: #555;
	}
`;
