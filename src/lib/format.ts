import type { Action, Condition, LogStatus } from "../types";

export function formatCondition(condition: Condition) {
  switch (condition.type) {
    case "ExtensionEquals":
      return `Extension is .${condition.value.replace(/^\./, "")}`;
    case "NameContains":
      return `Name contains "${condition.value}"`;
    case "NameStartsWith":
      return `Name starts with "${condition.value}"`;
    case "RegexMatch":
      return `Regex matches ${condition.value}`;
    case "SizeGreaterThanBytes":
      return `Size is greater than ${formatBytes(condition.value)}`;
    case "SizeLessThanBytes":
      return `Size is less than ${formatBytes(condition.value)}`;
    case "ModifiedBeforeDays":
      return `Modified more than ${condition.value} day(s) ago`;
  }
}

export function formatAction(action: Action) {
  switch (action.type) {
    case "MoveTo":
      return `Move to ${action.value}`;
    case "CopyTo":
      return `Copy to ${action.value}`;
    case "RenameTo":
      return `Rename to ${action.value}`;
    case "Delete":
      return "Delete permanently";
    case "SendToTrash":
      return "Send to trash";
    case "ExtractArchive":
      return `Extract archive to ${action.value}`;
  }
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function formatTimestamp(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function formatStatus(status: LogStatus | string) {
  return status.replace(/_/g, " ");
}

export function formatPath(path?: string | null) {
  return path ?? "No destination";
}
