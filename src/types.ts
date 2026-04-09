export type Condition =
  | { type: "ExtensionEquals"; value: string }
  | { type: "NameContains"; value: string }
  | { type: "NameStartsWith"; value: string }
  | { type: "RegexMatch"; value: string }
  | { type: "SizeGreaterThanBytes"; value: number }
  | { type: "SizeLessThanBytes"; value: number }
  | { type: "ModifiedBeforeDays"; value: number };

export type Action =
  | { type: "MoveTo"; value: string }
  | { type: "CopyTo"; value: string }
  | { type: "RenameTo"; value: string }
  | { type: "Delete" }
  | { type: "SendToTrash" }
  | { type: "ExtractArchive"; value: string };

export type ConditionType = Condition["type"];
export type ActionType = Action["type"];

export interface RulePayload {
  name: string;
  isActive: boolean;
  sourceDirectory: string;
  priority: number;
  requireDeleteConfirmation: boolean;
  conditions: Condition[];
  actions: Action[];
}

export interface Rule extends RulePayload {
  id: number;
  createdAt: string;
  updatedAt: string;
}

export type LogStatus = "success" | "error" | "skipped";
export type TriggerKind = "watch_event" | "manual_scan";

export interface LogEntry {
  id: number;
  timestamp: string;
  ruleId: number | null;
  ruleName: string | null;
  originalPath: string;
  newPath: string | null;
  actionType: string;
  status: LogStatus;
  message: string;
  trigger: TriggerKind;
}

export interface PreviewPlanItem {
  path: string;
  ruleId: number;
  ruleName: string;
  actions: Action[];
}

export interface ManualScanPreview {
  folderPath: string;
  totalFiles: number;
  matchedFiles: number;
  unmatchedFiles: number;
  items: PreviewPlanItem[];
}

export interface ScanProgress {
  runId: string;
  phase: string;
  total: number;
  processed: number;
  matched: number;
  succeeded: number;
  failed: number;
  skipped: number;
  currentPath: string | null;
}

export interface ScanFinished {
  runId: string;
  status: string;
  total: number;
  processed: number;
  matched: number;
  succeeded: number;
  failed: number;
  skipped: number;
}

export interface WatchActivity {
  ruleId: number;
  path: string;
  status: string;
  message: string;
}

export interface WatchStatus {
  enabled: boolean;
  watchedDirectories: string[];
  activeRuleCount: number;
}

export interface EngineErrorEvent {
  path: string | null;
  message: string;
}

export interface RuleFormEntry {
  type: ConditionType | ActionType;
  value: string;
}

export interface RuleFormValues {
  name: string;
  isActive: boolean;
  sourceDirectory: string;
  priority: number;
  requireDeleteConfirmation: boolean;
  conditions: Array<{ type: ConditionType; value: string }>;
  actions: Array<{ type: "MoveTo" | "CopyTo" | "RenameTo" | "Delete"; value: string }>;
}

export interface EngineEvents {
  progressByRunId: Record<string, ScanProgress>;
  finishedByRunId: Record<string, ScanFinished>;
  watchActivities: WatchActivity[];
  engineErrors: EngineErrorEvent[];
}
