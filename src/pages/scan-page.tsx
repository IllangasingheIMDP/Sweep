import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { startTransition, useEffect, useState } from "react";

import {
  cancelManualScan,
  executeManualScan,
  listRules,
  pickDirectory,
  previewManualScan,
  queryKeys,
} from "../lib/api";
import { formatAction } from "../lib/format";
import type { EngineEvents, ManualScanPreview } from "../types";

type ScanPageProps = {
  engineEvents: EngineEvents;
  onExecutionFinished: () => void;
};

export function ScanPage({ engineEvents, onExecutionFinished }: ScanPageProps) {
  const queryClient = useQueryClient();
  const [folderPath, setFolderPath] = useState("");
  const [selectedRuleIds, setSelectedRuleIds] = useState<number[]>([]);
  const [preview, setPreview] = useState<ManualScanPreview | null>(null);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [pickerBusy, setPickerBusy] = useState(false);

  const rulesQuery = useQuery({
    queryKey: queryKeys.rules,
    queryFn: listRules,
  });

  const previewMutation = useMutation({
    mutationFn: async () => previewManualScan(folderPath, selectedRuleIds),
    onSuccess: (result) => {
      startTransition(() => {
        setPreview(result);
      });
    },
  });

  const executeMutation = useMutation({
    mutationFn: async () => {
      if (!preview) {
        throw new Error("Preview a scan before you execute it.");
      }

      return executeManualScan({ items: preview.items });
    },
    onSuccess: (runId) => {
      setActiveRunId(runId);
      void queryClient.invalidateQueries({ queryKey: queryKeys.logs });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: cancelManualScan,
  });

  useEffect(() => {
    if (!activeRunId) {
      return;
    }

    if (engineEvents.finishedByRunId[activeRunId]) {
      onExecutionFinished();
    }
  }, [activeRunId, engineEvents.finishedByRunId, onExecutionFinished]);

  const activeRules = (rulesQuery.data ?? []).filter((rule) => rule.isActive);
  const eligibleRules = folderPath
    ? activeRules.filter((rule) => rule.sourceDirectory === folderPath)
    : [];
  const progress = activeRunId ? engineEvents.progressByRunId[activeRunId] : undefined;
  const finished = activeRunId ? engineEvents.finishedByRunId[activeRunId] : undefined;

  return (
    <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
      <section className="rounded-[2rem] border border-white/80 bg-white/85 p-6 shadow-panel backdrop-blur">
        <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Manual scan</p>
        <h2 className="mt-3 font-display text-3xl font-semibold text-slate">Preview before touching the filesystem</h2>
        <p className="mt-3 text-sm text-slate-500">
          Pick a folder, select which active rules should apply, then freeze a preview plan before execution. Sweep will emit live progress while the backend processes files.
        </p>

        <div className="mt-6 rounded-[1.75rem] border border-slate-200 bg-foam/70 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-slate-400">Target folder</p>
              <p className="mt-1 text-lg font-semibold text-slate">{folderPath || "Choose a folder to begin"}</p>
            </div>
            <button
              className="rounded-full bg-surf px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate disabled:cursor-not-allowed disabled:opacity-60"
              disabled={pickerBusy}
              onClick={async () => {
                setPickerBusy(true);
                try {
                  const next = await pickDirectory();
                  if (next) {
                    setFolderPath(next);
                    setPreview(null);
                    setActiveRunId(null);
                    setSelectedRuleIds([]);
                  }
                } finally {
                  setPickerBusy(false);
                }
              }}
              type="button"
            >
              {pickerBusy ? "Opening..." : "Select folder"}
            </button>
          </div>
        </div>

        <div className="mt-6 rounded-[1.75rem] border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-slate-400">Eligible active rules</p>
              <h3 className="mt-1 text-xl font-semibold text-slate">Subset selection for this run</h3>
            </div>
            <button
              className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate transition hover:border-surf hover:text-surf disabled:cursor-not-allowed disabled:opacity-60"
              disabled={!folderPath || !eligibleRules.length || previewMutation.isPending}
              onClick={() => void previewMutation.mutateAsync()}
              type="button"
            >
              {previewMutation.isPending ? "Building preview..." : "Build preview"}
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {!folderPath ? (
              <p className="rounded-3xl border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500">
                Select a folder first. Eligible rules are matched by exact watched source directory.
              </p>
            ) : eligibleRules.length ? (
              eligibleRules.map((rule) => {
                const selected = selectedRuleIds.includes(rule.id);
                return (
                  <label
                    key={rule.id}
                    className="flex items-start gap-3 rounded-3xl border border-slate-200 bg-foam/60 px-4 py-4"
                  >
                    <input
                      checked={selected}
                      className="mt-1 h-4 w-4 accent-surf"
                      onChange={(event) => {
                        setPreview(null);
                        setSelectedRuleIds((current) =>
                          event.target.checked
                            ? [...current, rule.id]
                            : current.filter((item) => item !== rule.id),
                        );
                      }}
                      type="checkbox"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-slate">
                        {rule.name} · priority {rule.priority}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {rule.conditions.length} conditions, {rule.actions.length} actions
                      </span>
                    </span>
                  </label>
                );
              })
            ) : (
              <p className="rounded-3xl border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500">
                No active rules currently own this folder. Create or enable a rule whose source directory exactly matches <span className="font-semibold text-slate">{folderPath}</span>.
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-[2rem] border border-white/80 bg-white/85 p-6 shadow-panel backdrop-blur">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Execution</p>
            <h2 className="mt-3 font-display text-3xl font-semibold text-slate">Frozen preview plan</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className="rounded-full bg-surf px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate disabled:cursor-not-allowed disabled:opacity-60"
              disabled={!preview?.items.length || executeMutation.isPending || Boolean(activeRunId && !finished)}
              onClick={() => void executeMutation.mutateAsync()}
              type="button"
            >
              {executeMutation.isPending ? "Starting..." : "Execute plan"}
            </button>
            <button
              className="rounded-full border border-ember/30 px-4 py-2 text-sm font-semibold text-ember transition hover:bg-ember/10 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={!activeRunId || Boolean(finished) || cancelMutation.isPending}
              onClick={() => activeRunId && void cancelMutation.mutateAsync(activeRunId)}
              type="button"
            >
              Cancel run
            </button>
          </div>
        </div>

        {preview ? (
          <div className="mt-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <SummaryCard label="Files scanned" value={preview.totalFiles} />
              <SummaryCard label="Files matched" value={preview.matchedFiles} />
              <SummaryCard label="Left untouched" value={preview.unmatchedFiles} />
            </div>

            {progress ? (
              <div className="rounded-[1.5rem] bg-foam/70 p-4">
                <div className="flex items-center justify-between text-sm text-slate">
                  <span className="font-semibold">Run progress</span>
                  <span>
                    {progress.processed} / {progress.total}
                  </span>
                </div>
                <div className="mt-3 h-3 overflow-hidden rounded-full bg-white">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-surf to-tide transition-all"
                    style={{
                      width: `${progress.total ? (progress.processed / progress.total) * 100 : 0}%`,
                    }}
                  />
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  {progress.currentPath ?? "Waiting for first file..."}
                </p>
              </div>
            ) : null}

            {finished ? (
              <div className="rounded-[1.5rem] border border-slate-200 bg-white px-4 py-4 text-sm text-slate">
                <p className="font-semibold capitalize text-surf">{finished.status.replace(/_/g, " ")}</p>
                <p className="mt-1 text-slate-500">
                  Processed {finished.processed} file(s): {finished.succeeded} succeeded, {finished.failed} failed, {finished.skipped} skipped.
                </p>
              </div>
            ) : null}

            <div className="max-h-[36rem] space-y-3 overflow-y-auto pr-1">
              {preview.items.length ? (
                preview.items.map((item) => (
                  <article key={item.path} className="rounded-[1.5rem] border border-slate-200 bg-white p-4">
                    <p className="text-sm font-semibold text-slate">{item.path}</p>
                    <p className="mt-1 text-xs uppercase tracking-[0.24em] text-slate-400">
                      {item.ruleName}
                    </p>
                    <ul className="mt-3 space-y-2">
                      {item.actions.map((action, index) => (
                        <li
                          key={`${item.path}-${index}`}
                          className={`rounded-2xl px-3 py-2 text-sm ${
                            action.type === "Delete" ? "bg-ember/10 text-slate" : "bg-foam/70 text-slate"
                          }`}
                        >
                          {formatAction(action)}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))
              ) : (
                <p className="rounded-3xl border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500">
                  The preview ran, but no files matched the selected rules in this folder.
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-5 rounded-3xl border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500">
            Build a preview to inspect matched files, risky delete actions, and the exact rule subset that will run.
          </p>
        )}
      </section>
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[1.5rem] bg-foam/70 px-4 py-4">
      <p className="text-xs uppercase tracking-[0.24em] text-slate-400">{label}</p>
      <p className="mt-3 font-display text-3xl font-semibold text-slate">{value}</p>
    </div>
  );
}
