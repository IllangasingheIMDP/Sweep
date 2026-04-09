import { useEffect, useEffectEvent, useState } from "react";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

import type {
  EngineErrorEvent,
  EngineEvents,
  ScanFinished,
  ScanProgress,
  WatchActivity,
} from "../types";

const MAX_FEED_ITEMS = 12;

export function useEngineEvents(): EngineEvents {
  const [progressByRunId, setProgressByRunId] = useState<Record<string, ScanProgress>>({});
  const [finishedByRunId, setFinishedByRunId] = useState<Record<string, ScanFinished>>({});
  const [watchActivities, setWatchActivities] = useState<WatchActivity[]>([]);
  const [engineErrors, setEngineErrors] = useState<EngineErrorEvent[]>([]);

  const handleProgress = useEffectEvent((payload: ScanProgress) => {
    setProgressByRunId((current) => ({
      ...current,
      [payload.runId]: payload,
    }));
  });

  const handleFinished = useEffectEvent((payload: ScanFinished) => {
    setFinishedByRunId((current) => ({
      ...current,
      [payload.runId]: payload,
    }));
  });

  const handleActivity = useEffectEvent((payload: WatchActivity) => {
    setWatchActivities((current) => [payload, ...current].slice(0, MAX_FEED_ITEMS));
  });

  const handleError = useEffectEvent((payload: EngineErrorEvent) => {
    setEngineErrors((current) => [payload, ...current].slice(0, MAX_FEED_ITEMS));
  });

  useEffect(() => {
    let unlisten: UnlistenFn[] = [];

    const setup = async () => {
      unlisten = await Promise.all([
        listen<ScanProgress>("scan-progress", (event) => handleProgress(event.payload)),
        listen<ScanFinished>("scan-finished", (event) => handleFinished(event.payload)),
        listen<WatchActivity>("watch-activity", (event) => handleActivity(event.payload)),
        listen<EngineErrorEvent>("engine-error", (event) => handleError(event.payload)),
      ]);
    };

    void setup();

    return () => {
      for (const dispose of unlisten) {
        dispose();
      }
    };
  }, [handleActivity, handleError, handleFinished, handleProgress]);

  return {
    progressByRunId,
    finishedByRunId,
    watchActivities,
    engineErrors,
  };
}
