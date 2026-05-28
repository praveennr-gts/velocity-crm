// Vitest global setup. Registers @testing-library/jest-dom matchers
// (toBeInTheDocument, toHaveClass, etc.) and provides a basic stub
// for window.matchMedia / IntersectionObserver — both used by some
// of our ported components and not present in jsdom by default.

import '@testing-library/jest-dom/vitest';

// jsdom doesn't ship matchMedia. A handful of components query it
// for responsive logic. Stub returns a no-op listener.
if (typeof window !== 'undefined' && !window.matchMedia) {
  // jsdom polyfill, test-only
  (window as unknown as { matchMedia: unknown }).matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
}

// IntersectionObserver — not used in our code today but RTL examples
// often need it; harmless stub.
if (typeof window !== 'undefined' && !window.IntersectionObserver) {
  // jsdom polyfill, test-only
  (window as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
  };
}
