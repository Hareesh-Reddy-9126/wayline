import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileText,
  GripVertical,
  Trash2,
} from 'lucide-react';
import { RoadTripStop, STOP_CATEGORY_LABELS } from '../types/trip';
import { formatDwellMinutes } from '../utils/tripMath';

interface StopCardProps {
  stop: RoadTripStop;
  globalIndex: number;
  totalStops: number;
  dayColor: string;
  isSelected: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  onSelect: () => void;
  onEditNote: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
  onDragStart: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
}

export function StopCard({
  stop,
  globalIndex,
  totalStops,
  dayColor,
  isSelected,
  isDragging,
  isDropTarget,
  onSelect,
  onEditNote,
  onMoveUp,
  onMoveDown,
  onRemove,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: StopCardProps) {
  const canMoveUp = globalIndex > 0;
  const canMoveDown = globalIndex < totalStops - 1;

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      data-testid={`stop-card-${globalIndex + 1}`}
      className={`group relative rounded-lg border transition-all duration-150 ${
        isDropTarget
          ? 'border-[#1B4D3E] ring-2 ring-[#1B4D3E]/20 bg-[#F2F7F5]'
          : isSelected
            ? 'border-[#1B4D3E] bg-[#F7FAF9]'
            : 'border-[#E4E7EC] bg-white hover:border-[#CFD4DC]'
      } ${isDragging ? 'opacity-45 scale-[0.99]' : 'opacity-100'}`}
    >
      <div className="flex items-start gap-2.5 p-3">
        {/* Drag Handle */}
        <button
          type="button"
          aria-label={`Drag to reorder stop ${globalIndex + 1}: ${stop.name}`}
          title="Drag to reorder"
          onMouseDown={e => e.stopPropagation()}
          className="mt-1 p-0.5 text-[#98A2B3] hover:text-[#344054] cursor-grab active:cursor-grabbing shrink-0 rounded"
        >
          <GripVertical className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Stop Number Marker */}
        <span
          className="mt-0.5 w-6 h-6 rounded-full flex items-center justify-center font-mono tabular-nums text-[11px] font-semibold text-white shrink-0"
          style={{ backgroundColor: dayColor }}
          aria-hidden="true"
        >
          {globalIndex + 1}
        </span>

        {/* Stop Main Content */}
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onSelect}
            className="text-left w-full group/title focus-visible:outline-[#1B4D3E] rounded"
          >
            <div className="text-sm font-semibold text-[#101828] group-hover/title:text-[#1B4D3E] transition-colors truncate">
              {stop.name}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#667085]">
              <span>{STOP_CATEGORY_LABELS[stop.category]}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{formatDwellMinutes(stop.dwellMinutes)}</span>
              {stop.bestTime.trim() && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{stop.bestTime.trim()}</span>
                </>
              )}
            </div>
          </button>

          {stop.scenicNote.trim() && (
            <p className="mt-1.5 text-xs text-[#475467] leading-relaxed line-clamp-2">
              {stop.scenicNote}
            </p>
          )}

          {/* Action Row */}
          <div className="mt-2 pt-2 border-t border-[#F2F4F7] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onEditNote}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1B4D3E] hover:underline whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              {stop.scenicNote.trim() ? 'Edit scenic note' : 'Add scenic note'}
            </button>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                disabled={!canMoveUp}
                onClick={onMoveUp}
                aria-label={`Move '${stop.name}' up`}
                className="p-1.5 rounded text-[#667085] hover:text-[#101828] hover:bg-[#F2F4F7] disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={!canMoveDown}
                onClick={onMoveDown}
                aria-label={`Move '${stop.name}' down`}
                className="p-1.5 rounded text-[#667085] hover:text-[#101828] hover:bg-[#F2F4F7] disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onRemove}
                aria-label={`Remove '${stop.name}'`}
                className="p-1.5 rounded text-[#667085] hover:text-[#B42318] hover:bg-[#FEF3F2] transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
