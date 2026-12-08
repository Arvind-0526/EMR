import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, X } from 'lucide-react';

export interface SearchableSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  className?: string;
  containerClassName?: string;
  disabled?: boolean;
  required?: boolean;
  theme?: 'light' | 'dark';
  noResultsText?: string;
  ariaLabel?: string;
}

interface MenuCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openUpward: boolean;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Select or type to search...',
  className = '',
  containerClassName,
  disabled = false,
  required = false,
  theme = 'light',
  noResultsText = 'No matching options',
  ariaLabel,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [searchText, setSearchText] = useState(selectedOption?.label ?? '');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [menuCoords, setMenuCoords] = useState<MenuCoords | null>(null);

  // Sync displayed text whenever external value or options change while not actively filtering
  useEffect(() => {
    if (!isFiltering) {
      setSearchText(selectedOption?.label ?? '');
    }
  }, [selectedOption, isFiltering]);

  const filteredOptions = useMemo(() => {
    if (!isFiltering || !searchText.trim()) return options;
    const query = searchText.trim().toLowerCase();
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(query) ||
        opt.value.toLowerCase().includes(query)
    );
  }, [options, isFiltering, searchText]);

  useEffect(() => {
    if (!isOpen) return;
    const selectedIdx = filteredOptions.findIndex((o) => o.value === value && !o.disabled);
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
  }, [isOpen, filteredOptions, value]);

  const updateMenuPosition = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const spaceBelow = viewportHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 210 && spaceAbove > spaceBelow;
    const maxHeight = Math.min(240, Math.max(120, openUpward ? spaceAbove : spaceBelow));
    const menuWidth = Math.min(Math.max(rect.width, 190), viewportWidth - 16);
    let left = rect.left;
    if (left + menuWidth > viewportWidth - 8) {
      left = Math.max(8, viewportWidth - menuWidth - 8);
    }

    setMenuCoords({
      top: openUpward ? rect.top - 4 : rect.bottom + 4,
      left,
      width: menuWidth,
      maxHeight,
      openUpward,
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updateMenuPosition();

    const handleScrollOrResize = () => updateMenuPosition();
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen, updateMenuPosition]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
      setIsFiltering(false);
      setSearchText(selectedOption?.label ?? '');
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [isOpen, selectedOption]);

  // Keep highlighted item scrolled into view
  useEffect(() => {
    if (!isOpen || !menuRef.current) return;
    const activeItem = menuRef.current.querySelector<HTMLElement>(
      `[data-option-index="${highlightedIndex}"]`
    );
    if (activeItem) {
      activeItem.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIndex, isOpen]);

  const handleSelectOption = (opt: SearchableSelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setSearchText(opt.label);
    setIsFiltering(false);
    setIsOpen(false);
  };

  const handleInputFocus = () => {
    if (disabled) return;
    setIsOpen(true);
    setIsFiltering(false);
    // Select text on focus so typing immediately filters without manual backspacing
    requestAnimationFrame(() => {
      inputRef.current?.select();
    });
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchText(e.target.value);
    setIsFiltering(true);
    if (!isOpen) setIsOpen(true);
    setHighlightedIndex(0);
  };

  const handleToggleChevron = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    if (isOpen) {
      setIsOpen(false);
      setIsFiltering(false);
      setSearchText(selectedOption?.label ?? '');
    } else {
      setIsOpen(true);
      setIsFiltering(false);
      inputRef.current?.focus();
    }
  };

  const handleClearSearch = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setSearchText('');
    setIsFiltering(true);
    setIsOpen(true);
    setHighlightedIndex(0);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      if (filteredOptions.length === 0) return;
      setHighlightedIndex((prev) => {
        let next = (prev + 1) % filteredOptions.length;
        let attempts = 0;
        while (filteredOptions[next]?.disabled && attempts < filteredOptions.length) {
          next = (next + 1) % filteredOptions.length;
          attempts++;
        }
        return next;
      });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      if (filteredOptions.length === 0) return;
      setHighlightedIndex((prev) => {
        let next = (prev - 1 + filteredOptions.length) % filteredOptions.length;
        let attempts = 0;
        while (filteredOptions[next]?.disabled && attempts < filteredOptions.length) {
          next = (next - 1 + filteredOptions.length) % filteredOptions.length;
          attempts++;
        }
        return next;
      });
    } else if (e.key === 'Enter') {
      if (isOpen) {
        e.preventDefault();
        const opt = filteredOptions[highlightedIndex];
        if (opt && !opt.disabled) {
          handleSelectOption(opt);
        }
      }
    } else if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        setIsOpen(false);
        setIsFiltering(false);
        setSearchText(selectedOption?.label ?? '');
      }
    } else if (e.key === 'Tab') {
      setIsOpen(false);
      setIsFiltering(false);
      setSearchText(selectedOption?.label ?? '');
    }
  };

  const isDark = theme === 'dark';
  const hasFullWidth = className.includes('w-full');
  const resolvedContainerClass =
    containerClassName || (hasFullWidth ? 'relative w-full' : 'relative inline-block');

  const inputValue = isFiltering ? searchText : selectedOption?.label ?? searchText;

  return (
    <div ref={containerRef} className={resolvedContainerClass}>
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={isOpen}
        aria-autocomplete="list"
        aria-label={ariaLabel}
        autoComplete="off"
        disabled={disabled}
        required={required}
        placeholder={placeholder}
        value={inputValue}
        onFocus={handleInputFocus}
        onClick={() => {
          if (!disabled && !isOpen) {
            setIsOpen(true);
            setIsFiltering(false);
          }
        }}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        className={`${className} pr-8 truncate`}
      />

      {/* Right controls: optional clear filter button + chevron */}
      <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
        {isOpen && isFiltering && searchText.length > 0 && !disabled && (
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={handleClearSearch}
            className={`p-0.5 rounded transition-colors ${
              isDark
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
            }`}
            title="Clear search filter"
            aria-label="Clear search filter"
          >
            <X className="w-3 h-3" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onMouseDown={handleToggleChevron}
          className={`p-0.5 rounded transition-colors ${
            isDark
              ? 'text-slate-400 hover:text-white'
              : 'text-slate-400 hover:text-slate-700'
          }`}
          aria-label="Toggle dropdown options"
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {/* Portal Dropdown Menu */}
      {isOpen &&
        menuCoords &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: menuCoords.openUpward ? undefined : menuCoords.top,
              bottom: menuCoords.openUpward ? window.innerHeight - menuCoords.top : undefined,
              left: menuCoords.left,
              width: menuCoords.width,
              maxHeight: menuCoords.maxHeight,
              zIndex: 9999,
            }}
            className={`overflow-y-auto rounded-md shadow-xl border text-xs py-1 ${
              isDark
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            {filteredOptions.length > 0 ? (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={`${opt.value}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    data-option-index={idx}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectOption(opt);
                    }}
                    className={`w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 transition-colors ${
                      opt.disabled
                        ? 'opacity-40 cursor-not-allowed'
                        : isDark
                        ? isSelected
                          ? 'bg-purple-600/30 text-white font-semibold'
                          : isHighlighted
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-200 hover:bg-slate-800'
                        : isSelected
                        ? 'bg-blue-600 text-white font-semibold'
                        : isHighlighted
                        ? 'bg-blue-50 text-blue-900'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isDark ? 'text-purple-400' : 'text-white'
                        }`}
                      />
                    )}
                  </button>
                );
              })
            ) : (
              <div
                className={`px-3 py-2 text-center text-[11px] ${
                  isDark ? 'text-slate-400' : 'text-slate-400'
                }`}
              >
                {noResultsText}
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
