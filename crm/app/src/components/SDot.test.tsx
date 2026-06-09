// Component-render smoke test for SDot — the simplest primitive in
// the app, ports across every status display. Validates the testing
// pipeline (React 19 + jsdom + RTL + Vitest) works end-to-end.

import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import SDot from './SDot';

describe('SDot', () => {
  it('renders a span with the tier color background', () => {
    const { container } = render(<SDot status="Hot" />);
    const dot = container.querySelector('span');
    expect(dot).not.toBeNull();
    expect(dot?.style.background).toBe('var(--danger)'); // SDot now uses the --danger token (jsdom returns the var() literal)
  });

  it('uses the muted fallback color for an unknown status', () => {
    const { container } = render(<SDot status="" />);
    const dot = container.querySelector('span');
    expect(dot?.style.background).toBe('rgb(148, 163, 184)'); // #94a3b8
  });

  it('honors the size prop', () => {
    const { container } = render(<SDot status="Warm" size={16} />);
    const dot = container.querySelector('span');
    expect(dot?.style.width).toBe('16px');
    expect(dot?.style.height).toBe('16px');
  });
});
