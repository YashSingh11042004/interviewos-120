import clsx from "clsx";

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={clsx("rounded-xl border border-line bg-panel p-4", className)} {...p} />
);
export const H = ({ children }: { children: React.ReactNode }) => (
  <h2 className="mb-2 text-xs font-medium uppercase tracking-wider text-muted">{children}</h2>
);
export const Stat = ({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) => (
  <Card>
    <div className="text-xs text-muted">{label}</div>
    <div className="mt-1 font-mono text-2xl tabular-nums">{value}</div>
    {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
  </Card>
);
export const Btn = ({ className, variant = "default", ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "default" | "primary" | "ghost" }) => (
  <button
    className={clsx(
      "rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors disabled:opacity-40",
      variant === "primary" && "bg-accent text-black hover:brightness-110",
      variant === "default" && "border border-line bg-panel2 hover:border-muted/50",
      variant === "ghost" && "text-muted hover:text-fg",
      className,
    )}
    {...p}
  />
);
