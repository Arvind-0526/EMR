import React, { useState, useRef, useEffect, useId } from 'react';
import { Search, X, Check, ChevronDown } from 'lucide-react';

export interface AutocompleteOption {
  value: string;
  label?: string;
  category?: string;
  secondary?: string; // e.g. ICD code, dosage, department
  meta?: any;
}

interface SmartAutocompleteProps {
  label?: string;
  placeholder?: string;
  value?: string | string[];
  onChange: (val: any, selectedOption?: AutocompleteOption) => void;
  options: (string | AutocompleteOption)[];
  multiple?: boolean;
  allowCustom?: boolean;
  required?: boolean;
  disabled?: boolean;
  helperText?: string;
  className?: string;
  inputClassName?: string;
  autoFocus?: boolean;
  showAllOnFocus?: boolean;
  onQueryChange?: (query: string) => void;
}

export const SmartAutocomplete: React.FC<SmartAutocompleteProps> = ({
  label,
  placeholder = 'Type to search...',
  value,
  onChange,
  options,
  multiple = false,
  allowCustom = true,
  required = false,
  disabled = false,
  helperText,
  className = '',
  inputClassName = '',
  autoFocus = false,
  showAllOnFocus = true,
  onQueryChange,
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  // Normalize options to uniform format
  const normalizedOptions: AutocompleteOption[] = React.useMemo(() => {
    return options.map((opt) => {
      if (typeof opt === 'string') {
        return { value: opt, label: opt };
      }
      return {
        ...opt,
        label: opt.label || opt.value,
      };
    });
  }, [options]);

  // Current values array
  const selectedValues: string[] = React.useMemo(() => {
    if (!value) return [];
    if (Array.isArray(value)) return value;
    return [value];
  }, [value]);

  // Filter options based on query
  const filteredOptions = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      if (showAllOnFocus) {
        // Exclude already selected if multiple
        return multiple
          ? normalizedOptions.filter((opt) => !selectedValues.includes(opt.value)).slice(0, 12)
          : normalizedOptions.slice(0, 12);
      }
      return [];
    }

    const available = multiple
      ? normalizedOptions.filter((opt) => !selectedValues.includes(opt.value))
      : normalizedOptions;

    // Prioritize starts-with, then contains
    const startsWith: AutocompleteOption[] = [];
    const contains: AutocompleteOption[] = [];

    available.forEach((opt) => {
      const labelLower = opt.label!.toLowerCase();
      const valLower = opt.value.toLowerCase();
      const secLower = opt.secondary ? opt.secondary.toLowerCase() : '';

      if (labelLower.startsWith(q) || valLower.startsWith(q) || secLower.startsWith(q)) {
        startsWith.push(opt);
      } else if (labelLower.includes(q) || valLower.includes(q) || secLower.includes(q)) {
        contains.push(opt);
      }
    });

    return [...startsWith, ...contains].slice(0, 12);
  }, [normalizedOptions, query, showAllOnFocus, multiple, selectedValues]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Update query when single value changes externally
  useEffect(() => {
    if (!multiple && typeof value === 'string') {
      setQuery(value);
    }
  }, [value, multiple]);

  const handleSelectOption = (opt: AutocompleteOption) => {
    if (multiple) {
      if (!selectedValues.includes(opt.value)) {
        onChange([...selectedValues, opt.value], opt);
      }
      setQuery('');
      onQueryChange?.('');
      setHighlightedIndex(-1);
      // Keep input focused for fast multiple entry
      inputRef.current?.focus();
    } else {
      const nextLabel = opt.label || opt.value;
      setQuery(nextLabel);
      onQueryChange?.(nextLabel);
      onChange(opt.value, opt);
      setIsOpen(false);
      setHighlightedIndex(-1);
    }
  };

  const handleRemoveChip = (valToRemove: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (multiple) {
      onChange(selectedValues.filter((v) => v !== valToRemove));
    }
  };

  const handleClearSingle = (e: React.MouseEvent) => {
    e.stopPropagation();
    setQuery('');
    onQueryChange?.('');
    onChange('');
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => {
        const next = prev < filteredOptions.length - 1 ? prev + 1 : 0;
        return next;
      });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => {
        const next = prev > 0 ? prev - 1 : filteredOptions.length - 1;
        return next;
      });
    } else if (e.key === 'Enter') {
      if (isOpen && highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
        e.preventDefault();
        handleSelectOption(filteredOptions[highlightedIndex]);
      } else if (allowCustom && query.trim()) {
        e.preventDefault();
        const customOpt: AutocompleteOption = { value: query.trim(), label: query.trim() };
        handleSelectOption(customOpt);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setHighlightedIndex(-1);
    } else if (e.key === 'Backspace' && !query && multiple && selectedValues.length > 0) {
      // Remove last chip on backspace if input empty
      onChange(selectedValues.slice(0, -1));
    }
  };

  // Highlight matched substrings
  const renderHighlighted = (text: string, highlight: string) => {
    if (!highlight.trim()) return <span>{text}</span>;
    const parts = text.split(new RegExp(`(${highlight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
    return (
      <span>
        {parts.map((part, i) =>
          part.toLowerCase() === highlight.toLowerCase() ? (
            <span key={i} className="font-bold text-blue-700 bg-blue-50 underline decoration-blue-400">
              {part}
            </span>
          ) : (
            <span key={i}>{part}</span>
          )
        )}
      </span>
    );
  };

  return (
    <div className={`relative flex flex-col ${className}`} ref={containerRef}>
      {label && (
        <label className="text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
          <span>
            {label}
            {required && <span className="text-red-500 ml-0.5">*</span>}
          </span>
          {multiple && selectedValues.length > 0 && (
            <span className="text-[11px] font-normal text-slate-500">
              {selectedValues.length} selected
            </span>
          )}
        </label>
      )}

      {/* Main Container */}
      <div
        onClick={() => {
          if (!disabled) {
            inputRef.current?.focus();
            setIsOpen(true);
          }
        }}
        className={`flex flex-wrap items-center gap-1.5 min-h-[38px] px-2.5 py-1 bg-white border rounded-md transition-colors text-sm ${
          disabled
            ? 'bg-slate-100 border-slate-200 cursor-not-allowed text-slate-400'
            : isOpen
            ? 'border-blue-600 ring-2 ring-blue-100 shadow-sm'
            : 'border-slate-300 hover:border-slate-400'
        } ${inputClassName}`}
      >
        {/* Multi-select chips */}
        {multiple &&
          selectedValues.map((chipVal) => {
            const opt = normalizedOptions.find((o) => o.value === chipVal);
            const chipLabel = opt?.label || chipVal;
            return (
              <span
                key={chipVal}
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-900 border border-blue-200 text-xs rounded font-medium"
              >
                <span>{chipLabel}</span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={(e) => handleRemoveChip(chipVal, e)}
                    className="p-0.5 hover:bg-blue-200 text-blue-700 rounded transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            );
          })}

        {/* Input element */}
        <div className="flex-1 flex items-center min-w-[120px]">
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={isOpen}
            aria-controls={listboxId}
            value={query}
            disabled={disabled}
            autoFocus={autoFocus}
            placeholder={multiple && selectedValues.length > 0 ? 'Add more...' : placeholder}
            onChange={(e) => {
              const nextVal = e.target.value;
              setQuery(nextVal);
              onQueryChange?.(nextVal);
              setIsOpen(true);
              setHighlightedIndex(0);
              if (!multiple) {
                onChange(nextVal);
              }
            }}
            onFocus={() => {
              setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            className="w-full bg-transparent border-none outline-none text-slate-900 placeholder:text-slate-400 text-sm py-1"
          />
        </div>

        {/* Action icons */}
        <div className="flex items-center gap-1 text-slate-400 shrink-0">
          {!multiple && query && !disabled && (
            <button
              type="button"
              onClick={handleClearSingle}
              className="p-1 hover:text-slate-600 rounded transition-colors"
              title="Clear"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-blue-600' : ''
            }`}
          />
        </div>
      </div>

      {helperText && <p className="text-[11px] text-slate-500 mt-1">{helperText}</p>}

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-slate-300 rounded-md shadow-lg max-h-60 overflow-y-auto py-1"
        >
          {filteredOptions.length > 0 ? (
            filteredOptions.map((opt, index) => {
              const isSelected = selectedValues.includes(opt.value);
              const isHighlighted = index === highlightedIndex;

              return (
                <div
                  key={opt.value}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault(); // Prevent input blur
                    handleSelectOption(opt);
                  }}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  className={`px-3 py-2 text-sm cursor-pointer flex items-center justify-between transition-colors ${
                    isHighlighted
                      ? 'bg-blue-50 text-blue-900 font-medium'
                      : isSelected
                      ? 'bg-slate-50 text-slate-900'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 pr-2">
                    {multiple && isSelected ? (
                      <Check className="w-4 h-4 text-blue-600 shrink-0" />
                    ) : (
                      <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                    <div className="truncate">
                      {renderHighlighted(opt.label || opt.value, query)}
                      {opt.category && (
                        <span className="text-[11px] text-slate-500 ml-2">
                          · {opt.category}
                        </span>
                      )}
                    </div>
                  </div>

                  {opt.secondary && (
                    <span className="text-xs font-mono text-slate-500 shrink-0 ml-2 px-1.5 py-0.5 bg-slate-100 rounded">
                      {opt.secondary}
                    </span>
                  )}
                </div>
              );
            })
          ) : query.trim() && allowCustom ? (
            <div
              onMouseDown={(e) => {
                e.preventDefault();
                handleSelectOption({ value: query.trim(), label: query.trim() });
              }}
              className="px-3 py-2.5 text-sm cursor-pointer hover:bg-blue-50 text-blue-700 flex items-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>
                Use custom: <span className="font-semibold">"{query.trim()}"</span>
              </span>
            </div>
          ) : (
            <div className="px-3 py-3 text-xs text-slate-500 text-center">
              No matching suggestions. Type to add custom value.
            </div>
          )}

          {/* Quick helper tip footer */}
          <div className="px-3 py-1 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500 flex justify-between">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>Esc Close</span>
          </div>
        </div>
      )}
    </div>
  );
};
