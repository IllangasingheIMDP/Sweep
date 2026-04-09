import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { listLogs, queryKeys } from "../lib/api";
import { formatPath, formatStatus, formatTimestamp } from "../lib/format";

export function HistoryPage() {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);

  const logsQuery = useQuery({
    queryKey: queryKeys.logs,
    queryFn: () => listLogs(500),
  });

  const logs = logsQuery.data ?? [];
  const filteredLogs = deferredSearch
    ? logs.filter((log) => {
        const haystack = [
          log.ruleName,
          log.originalPath,
          log.newPath,
          log.message,
          log.actionType,
          log.status,
          log.trigger,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(deferredSearch.toLowerCase());
      })
    : logs;

  return (
    <section className="rounded-[2rem] border border-white/80 bg-white/85 p-6 shadow-panel backdrop-blur">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-slate-400">History</p>
          <h2 className="mt-3 font-display text-3xl font-semibold text-slate">SQLite-backed audit trail</h2>
          <p className="mt-3 max-w-3xl text-sm text-slate-500">
            Every successful or failed action lands here with the original path, the resulting path when present, and the exact rule behind it.
          </p>
        </div>
        <input
          className="w-full rounded-2xl border border-slate-200 bg-foam/70 px-4 py-3 text-sm text-slate outline-none transition placeholder:text-slate-400 focus:border-surf focus:ring-2 focus:ring-surf/15 lg:max-w-sm"
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by rule, path, action, or message"
          value={search}
        />
      </div>

      <div className="mt-6 overflow-hidden rounded-[1.75rem] border border-slate-200">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-foam/80 text-left text-xs uppercase tracking-[0.22em] text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">When</th>
                <th className="px-4 py-3 font-semibold">Rule</th>
                <th className="px-4 py-3 font-semibold">Action</th>
                <th className="px-4 py-3 font-semibold">Original Path</th>
                <th className="px-4 py-3 font-semibold">New Path</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredLogs.length ? (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="align-top">
                    <td className="px-4 py-4 text-slate-500">{formatTimestamp(log.timestamp)}</td>
                    <td className="px-4 py-4">
                      <p className="font-semibold text-slate">{log.ruleName ?? "Deleted rule"}</p>
                      <p className="mt-1 text-xs uppercase tracking-[0.22em] text-slate-400">
                        {formatStatus(log.trigger)}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-slate">{formatStatus(log.actionType)}</td>
                    <td className="max-w-[22rem] px-4 py-4 text-slate-500">{log.originalPath}</td>
                    <td className="max-w-[22rem] px-4 py-4 text-slate-500">{formatPath(log.newPath)}</td>
                    <td className="px-4 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] ${
                          log.status === "success"
                            ? "bg-tide/20 text-surf"
                            : log.status === "error"
                              ? "bg-ember/15 text-ember"
                              : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="max-w-[20rem] px-4 py-4 text-slate-500">{log.message}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={7}>
                    No history entries match this filter yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
