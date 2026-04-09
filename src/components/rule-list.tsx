import { formatAction, formatCondition, formatTimestamp } from "../lib/format";
import { cn } from "../lib/cn";
import type { Rule } from "../types";

type RuleListProps = {
  rules: Rule[];
  busyRuleId?: number;
  onDelete: (ruleId: number) => Promise<void>;
  onEdit: (rule: Rule) => void;
  onToggle: (rule: Rule) => Promise<void>;
};

export function RuleList({ rules, busyRuleId, onDelete, onEdit, onToggle }: RuleListProps) {
  if (!rules.length) {
    return (
      <section className="rounded-[2rem] border border-dashed border-slate-300 bg-white/70 p-10 text-center shadow-panel">
        <p className="text-xs uppercase tracking-[0.3em] text-slate-400">No rules yet</p>
        <h3 className="mt-3 font-display text-3xl font-semibold text-slate">
          The builder is ready for your first workflow.
        </h3>
        <p className="mx-auto mt-3 max-w-xl text-sm text-slate-500">
          Start with one watched folder and one clear rule, then grow from there. Sweep will sort by priority and stop at the first matching active rule.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      {rules.map((rule) => (
        <article
          key={rule.id}
          className="rounded-[2rem] border border-white/80 bg-white/85 p-6 shadow-panel backdrop-blur"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="font-display text-2xl font-semibold text-slate">{rule.name}</h3>
                <span
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em]",
                    rule.isActive ? "bg-tide/20 text-surf" : "bg-slate-100 text-slate-500",
                  )}
                >
                  {rule.isActive ? "Active" : "Paused"}
                </span>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Priority {rule.priority}
                </span>
              </div>

              <p className="mt-3 text-sm text-slate-500">
                Watching <span className="font-semibold text-slate">{rule.sourceDirectory}</span>
              </p>
              <p className="mt-2 text-xs text-slate-400">
                Updated {formatTimestamp(rule.updatedAt)}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate transition hover:border-surf hover:text-surf"
                onClick={() => onEdit(rule)}
                type="button"
              >
                Edit
              </button>
              <button
                className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate transition hover:border-surf hover:text-surf"
                disabled={busyRuleId === rule.id}
                onClick={() => void onToggle(rule)}
                type="button"
              >
                {rule.isActive ? "Disable" : "Enable"}
              </button>
              <button
                className="rounded-full border border-ember/30 px-4 py-2 text-sm font-semibold text-ember transition hover:bg-ember/10"
                disabled={busyRuleId === rule.id}
                onClick={() => void onDelete(rule.id)}
                type="button"
              >
                Delete
              </button>
            </div>
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <div className="rounded-3xl bg-foam/70 p-5">
              <p className="text-xs uppercase tracking-[0.24em] text-slate-400">IF</p>
              <ul className="mt-3 space-y-2 text-sm text-slate">
                {rule.conditions.map((condition, index) => (
                  <li key={`${rule.id}-condition-${index}`} className="rounded-2xl bg-white px-4 py-3">
                    {formatCondition(condition)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-3xl bg-foam/70 p-5">
              <p className="text-xs uppercase tracking-[0.24em] text-slate-400">THEN</p>
              <ul className="mt-3 space-y-2 text-sm text-slate">
                {rule.actions.map((action, index) => (
                  <li
                    key={`${rule.id}-action-${index}`}
                    className={cn(
                      "rounded-2xl px-4 py-3",
                      action.type === "Delete" ? "bg-ember/10 text-slate" : "bg-white",
                    )}
                  >
                    {formatAction(action)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </article>
      ))}
    </section>
  );
}
