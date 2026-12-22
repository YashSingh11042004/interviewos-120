import { PIPELINE_COLUMNS, STAGE_LABEL } from "@/lib/hiring/domain";
import type { Stage } from "@/lib/hiring/types";

/** Pipeline steps in order. Rejected and withdrawn applications are shown as closed. */
export function StageProgress({ stage }: { stage: Stage }) {
  const current = PIPELINE_COLUMNS.indexOf(stage);
  const closed = current === -1;
  return (
    <div>
      <ol aria-label="Application progress" className="flex items-start">
        {PIPELINE_COLUMNS.map((st, i) => {
          const reached = !closed && i <= current;
          const isCurrent = i === current;
          const last = i === PIPELINE_COLUMNS.length - 1;
          return (
            <li
              key={st}
              aria-current={isCurrent ? "step" : undefined}
              className={`flex items-start ${last ? "" : "flex-1"}`}
            >
              <div className="flex w-16 flex-col items-center gap-1 sm:w-20">
                <span
                  className={`grid h-6 w-6 place-items-center rounded-full border text-[11px] font-semibold ${
                    reached ? "border-accent bg-accent text-white" : "border-line text-muted"
                  }`}
                >
                  {i + 1}
                </span>
                <span className={`text-center text-[11px] leading-tight ${reached ? "text-fg" : "text-muted"}`}>{STAGE_LABEL[st]}</span>
              </div>
              {!last && (
                <span
                  aria-hidden="true"
                  className={`mt-3 h-0.5 flex-1 ${reached && i < current ? "bg-accent" : "bg-line"}`}
                />
              )}
            </li>
          );
        })}
      </ol>
      {closed && <p className="mt-2 text-xs text-muted">This application is closed ({STAGE_LABEL[stage].toLowerCase()}).</p>}
    </div>
  );
}
