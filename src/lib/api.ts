import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

import type {
  LogEntry,
  ManualScanPreview,
  Rule,
  RulePayload,
  ScanFinished,
  ScanProgress,
  WatchStatus,
} from "../types";

type ExecuteManualScanRequest = {
  items: ManualScanPreview["items"];
};

export const queryKeys = {
  rules: ["rules"] as const,
  logs: ["logs"] as const,
  watchStatus: ["watch-status"] as const,
};

export async function listRules() {
  return invoke<Rule[]>("list_rules");
}

export async function createRule(payload: RulePayload) {
  return invoke<Rule>("create_rule", { payload });
}

export async function updateRule(ruleId: number, payload: RulePayload) {
  return invoke<Rule>("update_rule", { ruleId, payload });
}

export async function deleteRule(ruleId: number) {
  return invoke<void>("delete_rule", { ruleId });
}

export async function setRuleActive(ruleId: number, isActive: boolean) {
  return invoke<Rule>("set_rule_active", { ruleId, isActive });
}

export async function listLogs(limit = 250) {
  return invoke<LogEntry[]>("list_logs", { limit });
}

export async function setWatchMode(enabled: boolean) {
  return invoke<WatchStatus>("set_watch_mode", { enabled });
}

export async function getWatchStatus() {
  return invoke<WatchStatus>("get_watch_status");
}

export async function previewManualScan(folderPath: string, ruleIds: number[]) {
  return invoke<ManualScanPreview>("preview_manual_scan", {
    request: { folderPath, ruleIds },
  });
}

export async function executeManualScan(request: ExecuteManualScanRequest) {
  return invoke<string>("execute_manual_scan", { request });
}

export async function cancelManualScan(runId: string) {
  return invoke<boolean>("cancel_manual_scan", { runId });
}

export async function pickDirectory() {
  const result = await open({
    directory: true,
    multiple: false,
    title: "Select a folder",
  });

  return typeof result === "string" ? result : null;
}

export type { ScanFinished, ScanProgress };
