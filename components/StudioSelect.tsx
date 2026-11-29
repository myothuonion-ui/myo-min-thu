import React, { useEffect, useRef, useState } from 'react';
import { CheckIcon, ChevronDownIcon } from '@heroicons/react/24/solid';

export interface StudioSelectOption {
  value: string;
  label: string;
  group?: string;
  disabled?: boolean;
}

interface StudioSelectProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  options: StudioSelectOption[];
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  triggerClassName?: string;
}

export const StudioSelect: React.FC<StudioSelectProps> = ({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  disabled = false,
  placeholder = 'Select…',
  className = '',
  triggerClassName = '',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const current = options.find((option) => option.value === value);
  let lastGroup: string | undefined;

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      <select
        id={id}
        aria-label={ariaLabel}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="sr-only"
      >
        {options.map((option) => (
          <option key={`${option.group || ''}::${option.value}`} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>

      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`ink-dropdown-trigger w-full text-left text-sm disabled:cursor-not-allowed disabled:opacity-50 ${triggerClassName}`}
      >
        <span className="truncate font-bold text-[#163b38]">
          {current ? current.label : placeholder}
        </span>
        <ChevronDownIcon className={`h-4 w-4 shrink-0 text-[#647b72] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div role="listbox" aria-label={ariaLabel || 'Options'} className="ink-dropdown-menu">
          {options.map((option) => {
            const active = option.value === value;
            const showGroup = Boolean(option.group && option.group !== lastGroup);
            if (option.group) lastGroup = option.group;
            return (
              <React.Fragment key={`${option.group || ''}::${option.value}`}>
                {showGroup && <div className="ink-dropdown-group">{option.group}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  disabled={option.disabled}
                  onClick={() => {
                    if (option.disabled) return;
                    onChange(option.value);
                    setOpen(false);
                  }}
                  className={`ink-dropdown-item ${active ? 'is-selected' : ''} disabled:cursor-not-allowed disabled:opacity-45`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${active ? 'bg-[#277b62]' : 'bg-[#cbd8ce]'}`} />
                    <span className="truncate">{option.label}</span>
                  </span>
                  {active && <CheckIcon className="h-4 w-4 shrink-0 text-[#277b62]" />}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
};
