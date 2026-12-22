"use client";
import { smallBtnCls } from "./classes";

/** Up and down buttons for ordering a list. Position is the array index on save, so order matters. */
export function ReorderButtons({
  label,
  index,
  count,
  disabled,
  onMove,
}: {
  label: string;
  index: number;
  count: number;
  disabled?: boolean;
  onMove: (dir: -1 | 1) => void;
}) {
  return (
    <div className="flex gap-1">
      <button
        type="button"
        className={smallBtnCls}
        aria-label={`Move ${label} up`}
        disabled={disabled || index === 0}
        onClick={() => onMove(-1)}
      >
        Up
      </button>
      <button
        type="button"
        className={smallBtnCls}
        aria-label={`Move ${label} down`}
        disabled={disabled || index >= count - 1}
        onClick={() => onMove(1)}
      >
        Down
      </button>
    </div>
  );
}
