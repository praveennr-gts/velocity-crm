// CLM-19695 — shared layout fix for NextUI modals.
//
// All NextUI <Modal> instances shared three defects (the contact-results
// modals, which use a custom overlay, were unaffected):
//   1. The app shell locks page scroll (body{overflow:hidden;height:100vh}),
//      and the modals used the default scrollBehavior="normal", so tall modals
//      grew past the viewport and pushed their header off-screen with no way
//      to scroll to it  →  scrollBehavior="inside" keeps the header/footer
//      pinned and scrolls only the body.
//   2. Many modals were pinned with `absolute top-*`, which broke centering
//      and let them overflow the viewport  →  placement="center".
//   3. The app nav header (.top-nav) is z-index:500, but NextUI's modal
//      defaults to z-50, so the opaque nav painted over the modal's header and
//      buried the close button  →  raise the modal above the nav.
//
// Usage: spread `modalFixProps` onto the <Modal>, and merge `modalFixClassNames`
// into its `classNames`. Full-screen (size="full") modals only need the
// z-index slots — they should not be centered or inner-scrolled.

export const modalFixProps = {
	placement: "center",
	scrollBehavior: "inside",
} as const;

export const modalFixClassNames = {
	// Sit above the app nav header (.top-nav is z-index:500; NextUI default is z-50).
	wrapper: "z-[1001]",
	backdrop: "z-[1000]",
} as const;
