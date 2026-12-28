import React, { useEffect, useState } from 'react';
import './YearProgress.css';

const REFRESH_MILLISECONDS = 60 * 1000;

/**
 * How far through its calendar year the given moment is, in the visitor's own time zone.
 * Rounded down to one decimal, so the bar never shows 100% before New Year.
 */
export const yearProgress = (moment) => {
  const year = moment.getFullYear();
  const yearStart = new Date(year, 0, 1);
  const nextYearStart = new Date(year + 1, 0, 1);
  const fraction = (moment - yearStart) / (nextYearStart - yearStart);
  return { year, percent: Math.floor(fraction * 1000) / 10 };
};

const YearProgress = () => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), REFRESH_MILLISECONDS);
    return () => clearInterval(timer);
  }, []);

  const { year, percent } = yearProgress(now);
  const percentText = `${percent.toFixed(1)}%`;

  return (
    <div className="year-progress">
      <p className="year-progress-label">
        {year} is {percentText} complete
      </p>
      <div className="year-progress-row">
        <div
          className="year-progress-track"
          role="progressbar"
          aria-label={`Progress through ${year}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div className="year-progress-fill" style={{ width: `${percent}%` }} />
        </div>
        <span className="year-progress-percent">{percentText}</span>
      </div>
    </div>
  );
};

export default YearProgress;
