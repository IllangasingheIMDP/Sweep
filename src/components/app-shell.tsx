import { NavLink, Outlet } from "react-router-dom";

import { cn } from "../lib/cn";
import type { EngineEvents, LogEntry, Rule, WatchStatus } from "../types";

type AppShellProps = {
  rules: Rule[];
  logs: LogEntry[];
  watchStatus?: WatchStatus;
  watchBusy: boolean;
  engineEvents: EngineEvents;
  onWatchToggle: (enabled: boolean) => Promise<unknown>;
};

const navItems = [
  { to: "/", label: "Overview" },
  { to: "/rules", label: "Rules" },
  { to: "/scan", label: "Run Scan" },
  { to: "/history", label: "History" },
];

export function AppShell({
  rules,
  logs,
  watchStatus,
  watchBusy,
  engineEvents,
  onWatchToggle,
}: AppShellProps) {
  const activeRules = rules.filter((rule) => rule.isActive).length;

  return (
    <div className="min-h-screen bg-sweep-grid bg-[size:18px_18px]">
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <header className="mb-6 overflow-hidden rounded-[2rem] border border-white/70 bg-white/80 shadow-panel backdrop-blur">
          <div className="border-b border-slate-200/70 bg-gradient-to-r from-surf to-slate px-6 py-8 text-white">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <p className="text-sm uppercase tracking-[0.35em] text-white/70">Sweep v1</p>
                <h1 className="mt-3 font-display text-4xl font-semibold leading-tight sm:text-5xl">
                  File automation with a careful audit trail.
                </h1>
                <p className="mt-4 max-w-xl text-sm text-white/80 sm:text-base">
                  Build Linux-first watch rules, preview legacy cleanup before it runs, and keep a clear trail of every move, copy, rename, and delete.
                </p>
              </div>
              <div className="grid gap-3 rounded-[1.75rem] bg-white/10 p-4 backdrop-blur sm:min-w-[330px]">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <StatBubble label="Rules" value={rules.length} />
                  <StatBubble label="Active" value={activeRules} />
                  <StatBubble label="Logs" value={logs.length} />
                  <StatBubble label="Watcher" value={watchStatus?.enabled ? "On" : "Off"} />
                </div>
                <button
                  className={cn(
                    "rounded-full px-4 py-3 text-sm font-semibold transition",
                    watchStatus?.enabled
                      ? "bg-tide text-slate hover:bg-white"
                      : "bg-white text-surf hover:bg-foam",
                  )}
                  disabled={watchBusy}
                  onClick={() => void onWatchToggle(!watchStatus?.enabled)}
                  type="button"
                >
                  {watchBusy
                    ? "Updating watch mode..."
                    : watchStatus?.enabled
                      ? "Pause watch mode"
                      : "Start watch mode"}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4 px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
            <nav className="flex flex-wrap gap-2">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  className={({ isActive }) =>
                    cn(
                      "rounded-full px-4 py-2 text-sm font-medium transition",
                      isActive
                        ? "bg-surf text-white shadow-lg shadow-surf/20"
                        : "bg-slate-100 text-slate hover:bg-slate-200",
                    )
                  }
                  end={item.to === "/"}
                  to={item.to}
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="flex flex-wrap gap-3 text-xs text-slate-500">
              <span className="rounded-full bg-slate-100 px-3 py-2">
                Watching {watchStatus?.watchedDirectories.length ?? 0} folders
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-2">
                {engineEvents.watchActivities.length} live watch events this session
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-2">
                {engineEvents.engineErrors.length} engine warnings this session
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function StatBubble({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3">
      <div className="text-xs uppercase tracking-[0.24em] text-white/65">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-white">{value}</div>
    </div>
  );
}
