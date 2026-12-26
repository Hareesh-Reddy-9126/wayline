import React, { useState } from 'react';
import { Compass, Loader2, Plus, Trash2 } from 'lucide-react';
import { RoadTrip, StarterTemplate } from '../types/trip';

interface TripsPanelProps {
  trips: RoadTrip[];
  activeTripId: string | null;
  starters: StarterTemplate[];
  isResolvingStarter: boolean;
  starterError: string | null;
  onSelectTrip: (tripId: string) => void;
  onCreateBlankTrip: (title: string) => void;
  onDeleteTrip: (tripId: string) => void;
  onLoadStarter: (template: StarterTemplate) => void;
}

export function TripsPanel({
  trips,
  activeTripId,
  starters,
  isResolvingStarter,
  starterError,
  onSelectTrip,
  onCreateBlankTrip,
  onDeleteTrip,
  onLoadStarter,
}: TripsPanelProps) {
  const [newTitle, setNewTitle] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) {
      setTitleError('Enter a name for your new trip.');
      return;
    }
    setTitleError(null);
    onCreateBlankTrip(trimmed);
    setNewTitle('');
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-5 pt-5 pb-4 border-b border-[#E4E7EC] bg-white">
        <h2 className="font-display text-lg font-semibold tracking-tight text-[#101828]">
          Your road trips
        </h2>
        <p className="mt-0.5 text-xs text-[#667085]">
          Saved locally in this browser. Create a blank route or load a scenic starter.
        </p>

        <form onSubmit={handleSubmit} className="mt-3.5 flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <label htmlFor="new-trip-title" className="sr-only">
              New trip name
            </label>
            <input
              id="new-trip-title"
              type="text"
              value={newTitle}
              onChange={e => {
                setNewTitle(e.target.value);
                if (titleError) setTitleError(null);
              }}
              placeholder="New trip name…"
              className="w-full h-9 px-3 text-sm text-[#101828] bg-white border border-[#D0D5DD] rounded-lg focus:border-[#1B4D3E]"
            />
            {titleError && (
              <p role="alert" className="mt-1 text-xs text-[#B42318]">
                {titleError}
              </p>
            )}
          </div>
          <button
            type="submit"
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-[#1B4D3E] hover:bg-[#153D31] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Create
          </button>
        </form>
      </div>

      <div className="flex-1 overflow-y-auto wayline-scroll px-5 py-5 space-y-6">
        {/* Saved Trips List */}
        <section aria-label="Saved trips" className="space-y-2.5">
          <h3 className="text-xs font-semibold text-[#475467]">Saved plans</h3>
          {trips.length === 0 ? (
            <p className="text-xs text-[#667085]">No saved trips yet.</p>
          ) : (
            trips.map(t => {
              const isActive = t.id === activeTripId;
              return (
                <div
                  key={t.id}
                  className={`flex items-center justify-between gap-2 p-3 rounded-lg border transition-colors ${
                    isActive
                      ? 'border-[#1B4D3E] bg-[#F7FAF9]'
                      : 'border-[#E4E7EC] bg-white hover:border-[#CFD4DC]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTrip(t.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="text-sm font-semibold text-[#101828] truncate">
                      {t.title}
                    </div>
                    <div className="mt-0.5 text-xs text-[#667085] tabular-nums">
                      {t.stops.length} {t.stops.length === 1 ? 'stop' : 'stops'} ·{' '}
                      {t.days.length} {t.days.length === 1 ? 'day' : 'days'}
                      {isActive ? ' · Open' : ''}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTrip(t.id)}
                    aria-label={`Delete trip '${t.title}'`}
                    className="p-1.5 rounded text-[#667085] hover:text-[#B42318] hover:bg-[#FEF3F2] shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })
          )}
        </section>

        {/* Curated Starters (resolved live from Google Maps Places API) */}
        <section aria-label="Scenic starter routes" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#475467]">
              Scenic starter routes
            </h3>
            {isResolvingStarter && (
              <span className="inline-flex items-center gap-1 text-xs text-[#1B4D3E]">
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                Loading…
              </span>
            )}
          </div>

          {starterError && (
            <p role="alert" className="text-xs text-[#B42318]">
              {starterError}
            </p>
          )}

          <div className="space-y-2.5">
            {starters.map(starter => (
              <button
                key={starter.id}
                type="button"
                disabled={isResolvingStarter}
                onClick={() => onLoadStarter(starter)}
                className="w-full text-left p-3.5 rounded-lg border border-[#E4E7EC] bg-white hover:border-[#1B4D3E] transition-colors disabled:opacity-60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#101828]">
                    {starter.title}
                  </span>
                  <Compass className="w-4 h-4 text-[#1B4D3E] shrink-0" aria-hidden="true" />
                </div>
                <p className="mt-1 text-xs text-[#475467] leading-relaxed">
                  {starter.subtitle}
                </p>
                <div className="mt-2 text-xs text-[#667085] tabular-nums">
                  {starter.region} · {starter.dayTitles.length} days · {starter.stops.length} stops
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
