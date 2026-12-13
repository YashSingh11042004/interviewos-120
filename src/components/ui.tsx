import clsx from "clsx";

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={clsx("rounded-2xl border border-line bg-panel p-4 shadow-[0_1px_2px_rgba(20,30,50,.04)]", className)} {...p} />
);
export const H = ({ children }: { children: React.ReactNode }) => (
  <h2 className="mb-3 text-xs font-semibold tracking-wide text-muted">{children}</h2>
);
export const Stat = ({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) => (
  <Card>
    <div className="text-xs font-medium text-muted">{label}</div>
    <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</div>
    {sub && <div className="mt-1 text-[11px] text-muted">{sub}</div>}
  </Card>
);
export const Btn = ({ className, variant = "default", ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "default" | "primary" | "ghost" }) => (
  <button
    className={clsx(
      "rounded-lg px-3 py-2 text-[13px] font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-40",
      variant === "primary" && "bg-accent text-white shadow-sm hover:-translate-y-0.5 hover:brightness-105 hover:shadow-md",
      variant === "default" && "border border-line bg-panel hover:bg-panel2",
      variant === "ghost" && "text-muted hover:bg-panel2 hover:text-fg",
      className,
    )}
    {...p}
  />
);
