import type { ReactNode } from "react";

export type ChoiceOption<T extends string> = {
  value: T;
  label: ReactNode;
  meta?: ReactNode;
  disabled?: boolean;
};

type Props<T extends string> = {
  value: T;
  options: Array<ChoiceOption<T>>;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
};

export default function ChoiceButtons<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  className = ""
}: Props<T>) {
  return (
    <div className={`choice-buttons ${className}`.trim()} role="radiogroup" aria-label={ariaLabel}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={option.disabled}
            className={`choice-button ${selected ? "is-selected" : ""}`.trim()}
            onClick={() => onChange(option.value)}
          >
            <span className="choice-button-label">{option.label}</span>
            {option.meta ? <span className="choice-button-meta">{option.meta}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
