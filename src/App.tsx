import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";

import { useEngineEvents } from "./hooks/use-engine-events";
import {
  getWatchStatus,
  listLogs,
  listRules,
  queryKeys,
  setWatchMode,
} from "./lib/api";
import { AppShell } from "./components/app-shell";
import { HistoryPage } from "./pages/history-page";
import { HomePage } from "./pages/home-page";
import { RulesPage } from "./pages/rules-page";
import { ScanPage } from "./pages/scan-page";

function App() {
  const queryClient = useQueryClient();
  const engineEvents = useEngineEvents();

  const rulesQuery = useQuery({
    queryKey: queryKeys.rules,
    queryFn: listRules,
  });

  const logsQuery = useQuery({
    queryKey: queryKeys.logs,
    queryFn: () => listLogs(250),
  });

  const watchStatusQuery = useQuery({
    queryKey: queryKeys.watchStatus,
    queryFn: getWatchStatus,
  });

  const watchMutation = useMutation({
    mutationFn: setWatchMode,
    onSuccess: (watchStatus) => {
      queryClient.setQueryData(queryKeys.watchStatus, watchStatus);
    },
  });

  return (
    <HashRouter>
      <Routes>
        <Route
          element={
            <AppShell
              engineEvents={engineEvents}
              rules={rulesQuery.data ?? []}
              logs={logsQuery.data ?? []}
              watchStatus={watchStatusQuery.data}
              watchBusy={watchMutation.isPending}
              onWatchToggle={(enabled) => watchMutation.mutateAsync(enabled)}
            />
          }
        >
          <Route
            index
            element={
              <HomePage
                engineErrors={engineEvents.engineErrors}
                logs={logsQuery.data ?? []}
                rules={rulesQuery.data ?? []}
                watchActivities={engineEvents.watchActivities}
                watchStatus={watchStatusQuery.data}
              />
            }
          />
          <Route path="rules" element={<RulesPage />} />
          <Route
            path="scan"
            element={
              <ScanPage
                engineEvents={engineEvents}
                onExecutionFinished={() => {
                  void queryClient.invalidateQueries({ queryKey: queryKeys.logs });
                }}
              />
            }
          />
          <Route path="history" element={<HistoryPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}

export default App;
