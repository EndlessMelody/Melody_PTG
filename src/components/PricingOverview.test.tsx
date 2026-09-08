// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PricingOverview } from './PricingOverview';

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }),
});

describe('PricingOverview', () => {
  it('shows all three packages without requiring interaction', () => {
    render(<PricingOverview />);

    expect(screen.getByText('125K')).toBeInTheDocument();
    expect(screen.getByText('500K')).toBeInTheDocument();
    expect(screen.getByText('800K')).toBeInTheDocument();
    expect(screen.getByText('600K')).toBeInTheDocument();
    expect(screen.getByText('1.000K')).toBeInTheDocument();
    expect(screen.getAllByText('25K')).toHaveLength(3);
    expect(screen.getAllByRole('article')).toHaveLength(3);
  });
});
