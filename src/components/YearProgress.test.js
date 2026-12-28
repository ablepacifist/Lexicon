import React from 'react';
import { render, screen } from '@testing-library/react';
import YearProgress, { yearProgress } from './YearProgress';

describe('yearProgress', () => {
  it('is 0% at the first moment of the year', () => {
    expect(yearProgress(new Date(2026, 0, 1, 0, 0, 0))).toEqual({ year: 2026, percent: 0 });
  });

  it('is just past halfway at noon on July 3', () => {
    expect(yearProgress(new Date(2026, 6, 3, 12, 0, 0)).percent).toBe(50.2);
  });

  it('never shows 100% before New Year', () => {
    expect(yearProgress(new Date(2026, 11, 31, 23, 59, 59)).percent).toBe(99.9);
  });

  it('counts the extra day in a leap year', () => {
    // March 1 is day 60 of 365 in 2026 and day 61 of 366 in 2028.
    expect(yearProgress(new Date(2026, 2, 1)).percent).toBe(16.1);
    expect(yearProgress(new Date(2028, 2, 1)).percent).toBe(16.3);
  });
});

describe('YearProgress', () => {
  afterEach(() => jest.useRealTimers());

  it('shows the year, the percentage and a filled bar', () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 28, 12, 0, 0));
    render(<YearProgress />);
    expect(screen.getByText('2026 is 99.0% complete')).toBeInTheDocument();
    const bar = screen.getByRole('progressbar', { name: 'Progress through 2026' });
    expect(bar).toHaveAttribute('aria-valuenow', '99');
    expect(bar.firstChild).toHaveStyle({ width: '99%' });
  });
});
