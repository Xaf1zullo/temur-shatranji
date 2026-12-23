import React from 'react';

interface SegmentedControlProps<T extends string> {
  label: string;
  options: Array<{ value: T; label: string; icon?: React.ReactNode }>;
  value: T;
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  const index = options.findIndex((o) => o.value === value);
  return (
    <div className="segmented-field">
      <span className="field-label">{label}</span>
      <div className="segmented" role="group" aria-label={label}>
        <span
          className="segmented-thumb"
          style={{ width: `${100 / options.length}%`, transform: `translateX(${index * 100}%)` }}
          aria-hidden="true"
        />
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            className="segmented-option"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
          >
            {o.icon}
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
