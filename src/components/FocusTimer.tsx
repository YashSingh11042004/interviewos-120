"use client";
import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { addMinutes } from "@/lib/actions";
import { Card } from "@/components/ui";

type TimerMode = "focus" | "short" | "long";
type BlockKey = "A" | "B" | "C" | "D";
type StudyBlock = { block: BlockKey; title: string };

const BREAK_MINUTES: Record<Exclude<TimerMode, "focus">, number> = { short: 5, long: 15 };
const CIRCUMFERENCE = 2 * Math.PI * 45;

export function FocusTimer({ day, blocks }: { day: number; blocks: StudyBlock[] }) {
  const [mode, setMode] = useState<TimerMode>("focus");
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [selectedBlock, setSelectedBlock] = useState<BlockKey>(blocks[0]?.block ?? "A");
  const [remaining, setRemaining] = useState(25 * 60);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [notice, setNotice] = useState("");

  const duration = mode === "focus" ? focusMinutes : BREAK_MINUTES[mode];

  useEffect(() => {
    if (deadline === null) return;
    const tick = () => {
      const secondsLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(secondsLeft);
      if (secondsLeft === 0) {
        setDeadline(null);
        if (mode === "focus") {
          addMinutes(day, selectedBlock, focusMinutes);
          setNotice(`${focusMinutes} focus minutes saved to Block ${selectedBlock}.`);
          setMode("short");
          setRemaining(BREAK_MINUTES.short * 60);
        } else {
          setNotice("Break finished. Ready for another round?");
          setMode("focus");
          setRemaining(focusMinutes * 60);
        }
      }
    };
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [deadline, day, focusMinutes, mode, selectedBlock]);

  const changeMode = (nextMode: TimerMode) => {
    if (deadline !== null) return;
    setMode(nextMode);
    setRemaining((nextMode === "focus" ? focusMinutes : BREAK_MINUTES[nextMode]) * 60);
    setNotice("");
  };

  const changeFocusDuration = (minutes: number) => {
    if (deadline !== null) return;
    setFocusMinutes(minutes);
    if (mode === "focus") setRemaining(minutes * 60);
    setNotice("");
  };

  const start = () => {
    setNotice("");
    setDeadline(Date.now() + remaining * 1000);
  };

  const pause = () => {
    if (deadline === null) return;
    setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    setDeadline(null);
  };

  const reset = () => {
    setDeadline(null);
    setRemaining(duration * 60);
    setNotice("");
  };

  const progress = 1 - remaining / (duration * 60);
  const dashOffset = CIRCUMFERENCE * (1 - progress);
  const minutes = Math.floor(remaining / 60).toString().padStart(2, "0");
  const seconds = (remaining % 60).toString().padStart(2, "0");

  return (
    <Card className="flex min-h-[300px] flex-col overflow-hidden p-0">
      <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-accent/10 text-accent">
            <Timer size={16} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold">Focus timer</h2>
            <p className="text-[11px] text-muted">One thing at a time</p>
          </div>
        </div>
        <div className="flex rounded-lg bg-panel2 p-1" aria-label="Timer mode">
          {(["focus", "short", "long"] as const).map((timerMode) => (
            <button
              key={timerMode}
              type="button"
              onClick={() => changeMode(timerMode)}
              aria-pressed={mode === timerMode}
              className={`rounded-md px-2 py-1.5 text-[10px] font-semibold capitalize transition ${
                mode === timerMode ? "bg-panel text-fg shadow-sm" : "text-muted hover:text-fg"
              }`}
            >
              {timerMode === "short" ? "Short break" : timerMode === "long" ? "Long break" : "Focus"}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center px-5 py-4">
        <div className="relative grid h-36 w-36 place-items-center">
          <svg className="absolute inset-0 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="45" fill="none" stroke="var(--line)" strokeWidth="3" />
            <circle
              cx="50"
              cy="50"
              r="45"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-300"
            />
          </svg>
          <div className="text-center" role="timer" aria-label={`${minutes} minutes ${seconds} seconds remaining`}>
            <div className="font-mono text-[34px] font-medium tracking-tight tabular-nums">{minutes}:{seconds}</div>
            <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
              {mode === "focus" ? "Stay in flow" : "Take a breather"}
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2">
          {mode === "focus" && (
            <div className="flex rounded-lg border border-line p-0.5" aria-label="Focus length">
              {[25, 50].map((length) => (
                <button
                  key={length}
                  type="button"
                  disabled={deadline !== null}
                  onClick={() => changeFocusDuration(length)}
                  aria-pressed={focusMinutes === length}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                    focusMinutes === length ? "bg-panel2 text-fg" : "text-muted hover:text-fg"
                  } disabled:cursor-not-allowed`}
                >
                  {length} min
                </button>
              ))}
            </div>
          )}
          {mode === "focus" && blocks.length > 0 && (
            <label className="sr-only" htmlFor="focus-block">Study block to track</label>
          )}
          {mode === "focus" && blocks.length > 0 && (
            <select
              id="focus-block"
              value={selectedBlock}
              disabled={deadline !== null}
              onChange={(event) => setSelectedBlock(event.target.value as BlockKey)}
              className="max-w-[155px] rounded-lg border border-line bg-panel px-2 py-1.5 text-[11px] text-muted outline-none focus:border-accent disabled:opacity-60"
            >
              {blocks.map((block) => (
                <option key={block.block} value={block.block}>
                  Block {block.block} · {block.title}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={deadline === null ? start : pause}
            className="inline-flex min-w-32 items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
          >
            {deadline === null ? <Play size={15} fill="currentColor" aria-hidden="true" /> : <Pause size={15} fill="currentColor" aria-hidden="true" />}
            {deadline === null ? "Start focus" : "Pause"}
          </button>
          <button
            type="button"
            onClick={reset}
            aria-label="Reset timer"
            className="grid h-10 w-10 place-items-center rounded-xl border border-line text-muted transition hover:bg-panel2 hover:text-fg"
          >
            <RotateCcw size={15} aria-hidden="true" />
          </button>
        </div>
        <p className="mt-2 min-h-4 text-center text-[10px] text-muted" role="status">
          {notice || (mode === "focus" ? "Completed focus sessions are added to your study log." : "A short pause helps you come back sharper.")}
        </p>
      </div>
    </Card>
  );
}
