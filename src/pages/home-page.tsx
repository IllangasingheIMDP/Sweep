import type { EngineErrorEvent, LogEntry, Rule, WatchActivity, WatchStatus } from "../types";
import { formatTimestamp } from "../lib/format";

type HomePageProps = {
  rules: Rule[];
  logs: LogEntry[];
  watchStatus?: WatchStatus;
  watchActivities: WatchActivity[];
  engineErrors: EngineErrorEvent[];
};

export function HomePage({
  rules,
  logs,
  watchStatus,
  watchActivities,
  engineErrors,
}: HomePageProps) {
  return (
    <div className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
      <section className="rounded-[2rem] border border-white/80 bg-white/85 p-6 shadow-panel backdrop-blur">
        <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Overview</p>
        <h2 className="mt-3 font-display text-3xl font-semibold text-slate">
          Sweep keeps automation visible, not mysterious.
        </h2>
        <p className="mt-3 max-w-3xl text-sm text-slate-500">
          Watch mode handles new arrivals immediately, while manual scan lets you dry-run large cleanup jobs before committing. Every result lands in local SQLite history so you can always answer “what happened to that file?”
        </p>

        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Configured rules" value={rules.length} tone="surf" />
          <MetricCard label="Watched folders" value={watchStatus?.watchedDirectories.length ?? 0} tone="tide" />
          <MetricCard label="Recent log entries" value={logs.length} tone="ember" />
          <MetricCard label="Engine warnings" value={engineErrors.length} tone="slate" />
        </div>

        <div className="mt-6 rounded-[1.75rem] bg-foam/80 p-5">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-400">Linux-first status</p>
          <div className="mt-3 flex flex-wrap gap-3 text-sm">
            <Badge text="Ubuntu 24.04 target" />
            <Badge text="SQLite audit trail" />
            <Badge text="Tray watch mode" />
            <Badge text="Preview-first manual scan" />
            <Badge text="Windows seams isolated in Rust modules" />
          </div>
        </div>
      </section>

      <div className="space-y-6">
        <FeedCard
          empty="No watch-mode activity yet in this session."
          title="Live Watch Feed"
          items={watchActivities.map((activity) => ({
            id: `${activity.ruleId}-${activity.path}`,
            title: activity.message,
            meta: activity.path,
            tone: activity.status === "success" ? "text-surf" : "text-ember",
          }))}
        />

        <FeedCard
          empty="No engine errors so far."
          title="Engine Notes"
          items={engineErrors.map((error, index) => ({
            id: `${error.message}-${index}`,
            title: error.message,
            meta: error.path ?? "General engine event",
            tone: "text-ember",
          }))}
        />

        <FeedCard
          empty="No history entries loaded yet."
          title="Recent History"
          items={logs.slice(0, 6).map((log) => ({
            id: String(log.id),
            title: `${log.actionType} · ${log.ruleName ?? "Rule removed"}`,
            meta: `${formatTimestamp(log.timestamp)} · ${log.originalPath}`,
            tone: log.status === "success" ? "text-surf" : "text-ember",
          }))}
        />
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "surf" | "tide" | "ember" | "slate";
}) {
  const classes = {
    surf: "from-surf/15 to-surf/5 text-surf",
    tide: "from-tide/35 to-tide/10 text-surf",
    ember: "from-ember/20 to-ember/5 text-ember",
    slate: "from-slate/15 to-slate/5 text-slate",
  };

  return (
    <div className={`rounded-[1.75rem] bg-gradient-to-br ${classes[tone]} p-5`}>
      <p className="text-xs uppercase tracking-[0.24em] text-slate-500">{label}</p>
      <p className="mt-4 font-display text-4xl font-semibold text-current">{value}</p>
    </div>
  );
}

function Badge({ text }: { text: string }) {
  return <span className="rounded-full bg-white px-3 py-2 text-xs font-semibold text-slate">{text}</span>;
}

function FeedCard({
  title,
  items,
  empty,
}: {
  title: string;
  items: Array<{ id: string; title: string; meta: string; tone: string }>;
  empty: string;
}) {
  return (
    <section className="rounded-[2rem] border border-white/80 bg-white/85 p-6 shadow-panel backdrop-blur">
      <h3 className="font-display text-2xl font-semibold text-slate">{title}</h3>
      <div className="mt-4 space-y-3">
        {items.length ? (
          items.map((item) => (
            <article key={item.id} className="rounded-3xl bg-foam/70 px-4 py-4">
              <p className={`text-sm font-semibold ${item.tone}`}>{item.title}</p>
              <p className="mt-1 text-xs text-slate-500">{item.meta}</p>
            </article>
          ))
        ) : (
          <p className="rounded-3xl border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500">
            {empty}
          </p>
        )}
      </div>
    </section>
  );
}
