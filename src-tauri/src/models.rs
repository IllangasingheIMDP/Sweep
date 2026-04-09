use std::path::PathBuf;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rule {
    pub id: i64,
    pub name: String,
    pub is_active: bool,
    pub source_directory: PathBuf,
    pub priority: i32,
    pub require_delete_confirmation: bool,
    pub conditions: Vec<Condition>,
    pub actions: Vec<Action>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RulePayload {
    pub name: String,
    pub is_active: bool,
    pub source_directory: PathBuf,
    pub priority: i32,
    pub require_delete_confirmation: bool,
    pub conditions: Vec<Condition>,
    pub actions: Vec<Action>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", content = "value")]
pub enum Condition {
    ExtensionEquals(String),
    NameContains(String),
    NameStartsWith(String),
    RegexMatch(String),
    SizeGreaterThanBytes(u64),
    SizeLessThanBytes(u64),
    ModifiedBeforeDays(u32),
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "type", content = "value")]
pub enum Action {
    MoveTo(PathBuf),
    CopyTo(PathBuf),
    RenameTo(String),
    Delete,
    SendToTrash,
    ExtractArchive(PathBuf),
}

impl Action {
    pub fn kind(&self) -> &'static str {
        match self {
            Self::MoveTo(_) => "move",
            Self::CopyTo(_) => "copy",
            Self::RenameTo(_) => "rename",
            Self::Delete => "delete",
            Self::SendToTrash => "send_to_trash",
            Self::ExtractArchive(_) => "extract_archive",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogEntry {
    pub id: i64,
    pub timestamp: String,
    pub rule_id: Option<i64>,
    pub rule_name: Option<String>,
    pub original_path: PathBuf,
    pub new_path: Option<PathBuf>,
    pub action_type: String,
    pub status: LogStatus,
    pub message: String,
    pub trigger: TriggerKind,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum LogStatus {
    Success,
    Error,
    Skipped,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TriggerKind {
    WatchEvent,
    ManualScan,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogDraft {
    pub timestamp: String,
    pub rule_id: Option<i64>,
    pub rule_name: Option<String>,
    pub original_path: PathBuf,
    pub new_path: Option<PathBuf>,
    pub action_type: String,
    pub status: LogStatus,
    pub message: String,
    pub trigger: TriggerKind,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewPlanItem {
    pub path: PathBuf,
    pub rule_id: i64,
    pub rule_name: String,
    pub actions: Vec<Action>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManualScanPreview {
    pub folder_path: PathBuf,
    pub total_files: usize,
    pub matched_files: usize,
    pub unmatched_files: usize,
    pub items: Vec<PreviewPlanItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManualScanRequest {
    pub folder_path: PathBuf,
    pub rule_ids: Vec<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExecuteManualScanRequest {
    pub items: Vec<PreviewPlanItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgress {
    pub run_id: String,
    pub phase: String,
    pub total: usize,
    pub processed: usize,
    pub matched: usize,
    pub succeeded: usize,
    pub failed: usize,
    pub skipped: usize,
    pub current_path: Option<PathBuf>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanFinished {
    pub run_id: String,
    pub status: String,
    pub total: usize,
    pub processed: usize,
    pub matched: usize,
    pub succeeded: usize,
    pub failed: usize,
    pub skipped: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatchActivity {
    pub rule_id: i64,
    pub path: PathBuf,
    pub status: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineErrorEvent {
    pub path: Option<PathBuf>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatchStatus {
    pub enabled: bool,
    pub watched_directories: Vec<PathBuf>,
    pub active_rule_count: usize,
}
