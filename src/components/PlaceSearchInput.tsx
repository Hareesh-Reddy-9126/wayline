import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { LatLngPoint } from '../types/trip';
import { isQuotaOrAuthError } from '../utils/tripMath';

export interface ResolvedPlaceSelection {
  placeId: string;
  name: string;
  formattedAddress: string;
  location: LatLngPoint;
}

interface PlaceSearchInputProps {
  placeholder?: string;
  ariaLabel?: string;
  inputId?: string;
  autoFocus?: boolean;
  onSelect: (place: ResolvedPlaceSelection) => void;
  className?: string;
  variant?: 'floating' | 'field';
  resetOnSelect?: boolean;
  externalError?: string | null;
}

export function PlaceSearchInput({
  placeholder = 'Search a city, overlook, or park…',
  ariaLabel = 'Search places',
  inputId,
  autoFocus = false,
  onSelect,
  className = '',
  variant = 'field',
  resetOnSelect = true,
  externalError = null,
}: PlaceSearchInputProps) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(query);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    setActiveIndex(-1);
  }, [suggestions]);

  const selectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const prediction = suggestion.placePrediction;
      if (!placesLib || !prediction) return;

      setIsResolving(true);
      setResolveError(null);
      try {
        const place = prediction.toPlace();
        await place.fetchFields({
          fields: ['id', 'displayName', 'formattedAddress', 'location'],
        });

        const loc = place.location;
        if (!loc) {
          setResolveError('No coordinates found for this place.');
          return;
        }

        const lat = typeof loc.lat === 'function' ? loc.lat() : (loc as unknown as number);
        const lng = typeof loc.lng === 'function' ? loc.lng() : (loc as unknown as number);
        const resolvedName =
          place.displayName || prediction.mainText?.text || prediction.text.text;

        onSelect({
          placeId: place.id || prediction.placeId || '',
          name: resolvedName,
          formattedAddress: place.formattedAddress || prediction.text.text,
          location: { lat, lng },
        });

        resetSession();
        setIsOpen(false);
        setQuery(resetOnSelect ? '' : resolvedName);
      } catch (err: unknown) {
        if (isQuotaOrAuthError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setResolveError('Search quota reached. Try again later.');
        } else {
          setResolveError('Could not load details for that place.');
        }
      } finally {
        setIsResolving(false);
      }
    },
    [placesLib, onSelect, resetSession, resetOnSelect]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      return;
    }
    if (!isOpen || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(prev => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(prev => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      void selectSuggestion(suggestions[activeIndex]);
    }
  };

  const showDropdown =
    isOpen &&
    query.trim().length >= 2 &&
    (isLoading || !!error || suggestions.length > 0 || !isLoading);

  const inputBase =
    variant === 'floating'
      ? 'bg-white/95 backdrop-blur-sm border border-[#D0D5DD] shadow-sm rounded-lg'
      : 'bg-white border border-[#D0D5DD] rounded-lg';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div
        className={`flex items-center gap-2 px-3 h-10 transition-colors focus-within:border-[#1B4D3E] ${inputBase}`}
      >
        {isLoading || isResolving ? (
          <Loader2 className="w-4 h-4 text-[#475467] shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          <Search className="w-4 h-4 text-[#667085] shrink-0" aria-hidden="true" />
        )}
        <input
          id={inputId}
          type="text"
          value={query}
          autoFocus={autoFocus}
          aria-label={ariaLabel}
          role="combobox"
          aria-expanded={showDropdown}
          aria-autocomplete="list"
          placeholder={placeholder}
          onChange={e => {
            setQuery(e.target.value);
            setResolveError(null);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          className="w-full min-w-0 bg-transparent text-sm text-[#101828] placeholder:text-[#667085] focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setResolveError(null);
              resetSession();
            }}
            aria-label="Clear search"
            className="p-1 text-[#667085] hover:text-[#101828] rounded shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {(resolveError || externalError) && (
        <p role="alert" className="mt-1.5 text-xs text-[#B42318]">
          {resolveError || externalError}
        </p>
      )}

      {showDropdown && (
        <div
          role="listbox"
          aria-label="Place suggestions"
          className="absolute left-0 right-0 mt-1.5 z-40 bg-white border border-[#E4E7EC] rounded-lg shadow-lg overflow-hidden max-h-72 overflow-y-auto wayline-scroll"
        >
          {error && (
            <div className="px-3.5 py-3 text-xs text-[#475467] flex items-center justify-between gap-2">
              <span>Unable to load place suggestions.</span>
              <button
                type="button"
                onClick={retry}
                className="font-medium text-[#1B4D3E] hover:underline whitespace-nowrap shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {!error && isLoading && suggestions.length === 0 && (
            <div className="px-3.5 py-3 text-xs text-[#667085]">Searching Google Maps…</div>
          )}

          {!error && !isLoading && suggestions.length === 0 && (
            <div className="px-3.5 py-3 text-xs text-[#667085]">
              No matching places found for “{query.trim()}”.
            </div>
          )}

          {suggestions.map((suggestion, idx) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            const main = pred.mainText?.text || pred.text.text;
            const secondary = pred.secondaryText?.text || '';
            const isActive = idx === activeIndex;
            return (
              <button
                key={pred.placeId || `${main}-${idx}`}
                type="button"
                role="option"
                aria-selected={isActive}
                onClick={() => void selectSuggestion(suggestion)}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 border-b border-[#F2F4F7] last:border-b-0 transition-colors ${
                  isActive ? 'bg-[#F2F4F7]' : 'bg-white hover:bg-[#F8F9FA]'
                }`}
              >
                <MapPin
                  className="w-4 h-4 text-[#1B4D3E] mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#101828] truncate">
                    {main}
                  </div>
                  {secondary && (
                    <div className="text-xs text-[#667085] truncate">{secondary}</div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
