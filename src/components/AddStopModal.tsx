import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  DWELL_OPTIONS,
  STOP_CATEGORY_LABELS,
  StopCategory,
  TripDay,
} from '../types/trip';
import { PlaceSearchInput, ResolvedPlaceSelection } from './PlaceSearchInput';

interface AddStopModalProps {
  open: boolean;
  days: TripDay[];
  initialDayId: string | null;
  onClose: () => void;
  onAddStop: (payload: {
    place: ResolvedPlaceSelection;
    dayId: string;
    category: StopCategory;
    dwellMinutes: number;
    bestTime: string;
    scenicNote: string;
  }) => void;
}

export function AddStopModal({
  open,
  days,
  initialDayId,
  onClose,
  onAddStop,
}: AddStopModalProps) {
  const [selectedPlace, setSelectedPlace] =
    useState<ResolvedPlaceSelection | null>(null);
  const [dayId, setDayId] = useState(initialDayId || days[0]?.id || '');
  const [category, setCategory] = useState<StopCategory>('overlook');
  const [dwellMinutes, setDwellMinutes] = useState(60);
  const [bestTime, setBestTime] = useState('');
  const [scenicNote, setScenicNote] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedPlace(null);
      setDayId(initialDayId || days[0]?.id || '');
      setCategory('overlook');
      setDwellMinutes(60);
      setBestTime('');
      setScenicNote('');
      setValidationError(null);
    }
  }, [open, initialDayId, days]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlace) {
      setValidationError('Select a destination from Google Maps search results first.');
      return;
    }
    setValidationError(null);
    onAddStop({
      place: selectedPlace,
      dayId: dayId || days[0]?.id || '',
      category,
      dwellMinutes,
      bestTime: bestTime.trim(),
      scenicNote: scenicNote.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101828]/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-stop-heading"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white rounded-xl border border-[#E4E7EC] shadow-xl">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
          <h2
            id="add-stop-heading"
            className="font-display text-lg font-semibold tracking-tight text-[#101828]"
          >
            Add a stop
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add stop dialog"
            className="p-1.5 rounded-md text-[#667085] hover:text-[#101828] hover:bg-[#F2F4F7]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label
              htmlFor="modal-place-search"
              className="block text-xs font-medium text-[#344054] mb-1.5"
            >
              Destination
            </label>
            <PlaceSearchInput
              inputId="modal-place-search"
              autoFocus
              resetOnSelect={false}
              placeholder="Search Google Maps…"
              ariaLabel="Search for a stop destination"
              externalError={validationError}
              onSelect={place => {
                setSelectedPlace(place);
                setValidationError(null);
              }}
            />
            {selectedPlace && (
              <p className="mt-1.5 text-xs text-[#475467]">
                Selected: <span className="font-medium text-[#101828]">{selectedPlace.name}</span>
                {selectedPlace.formattedAddress ? ` · ${selectedPlace.formattedAddress}` : ''}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="modal-day"
                className="block text-xs font-medium text-[#344054] mb-1.5"
              >
                Assign to day
              </label>
              <select
                id="modal-day"
                value={dayId}
                onChange={e => setDayId(e.target.value)}
                className="w-full h-9 px-2.5 text-sm text-[#101828] bg-white border border-[#D0D5DD] rounded-lg"
              >
                {days.map((d, idx) => (
                  <option key={d.id} value={d.id}>
                    Day {idx + 1}: {d.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="modal-category"
                className="block text-xs font-medium text-[#344054] mb-1.5"
              >
                Stop type
              </label>
              <select
                id="modal-category"
                value={category}
                onChange={e => setCategory(e.target.value as StopCategory)}
                className="w-full h-9 px-2.5 text-sm text-[#101828] bg-white border border-[#D0D5DD] rounded-lg"
              >
                {(Object.keys(STOP_CATEGORY_LABELS) as StopCategory[]).map(cat => (
                  <option key={cat} value={cat}>
                    {STOP_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="modal-dwell"
                className="block text-xs font-medium text-[#344054] mb-1.5"
              >
                Planned time
              </label>
              <select
                id="modal-dwell"
                value={dwellMinutes}
                onChange={e => setDwellMinutes(Number(e.target.value))}
                className="w-full h-9 px-2.5 text-sm text-[#101828] bg-white border border-[#D0D5DD] rounded-lg"
              >
                {DWELL_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="modal-besttime"
                className="block text-xs font-medium text-[#344054] mb-1.5"
              >
                Best timing
              </label>
              <input
                id="modal-besttime"
                type="text"
                value={bestTime}
                onChange={e => setBestTime(e.target.value)}
                placeholder="e.g. Sunset"
                className="w-full h-9 px-2.5 text-sm text-[#101828] bg-white border border-[#D0D5DD] rounded-lg"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="modal-note"
              className="block text-xs font-medium text-[#344054] mb-1.5"
            >
              Scenic note (optional)
            </label>
            <textarea
              id="modal-note"
              rows={3}
              value={scenicNote}
              onChange={e => setScenicNote(e.target.value)}
              placeholder="Parking tips, viewpoints, hikes, or lunch stops…"
              className="w-full px-3 py-2 text-sm text-[#101828] bg-white border border-[#D0D5DD] rounded-lg resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-xs font-medium text-[#344054] bg-white border border-[#D0D5DD] hover:bg-[#F8F9FA] rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 text-xs font-medium text-white bg-[#1B4D3E] hover:bg-[#153D31] rounded-lg transition-colors"
            >
              Add to itinerary
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
