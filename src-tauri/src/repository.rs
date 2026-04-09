use std::path::{Path, PathBuf};

use chrono::Utc;
use rusqlite::{params, OptionalExtension, Row};

use crate::{
    db::Database,
    error::{AppError, AppResult},
    models::{Action, LogDraft, LogEntry, LogStatus, Rule, RulePayload, TriggerKind},
    util::normalize_path,
};

#[derive(Debug, Clone)]
pub struct Repository {
    database: Database,
}

impl Repository {
    pub fn new(path: PathBuf) -> Self {
        Self {
            database: Database::new(path),
        }
    }

    pub fn initialize(&self) -> AppResult<()> {
        self.database.initialize()
    }

    pub fn database_path(&self) -> &Path {
        self.database.path()
    }

    pub fn list_rules(&self) -> AppResult<Vec<Rule>> {
        let connection = self.database.open()?;
        let mut statement = connection.prepare(
            "SELECT id, name, is_active, source_directory, priority, require_delete_confirmation, conditions_json, actions_json, created_at, updated_at
             FROM rules
             ORDER BY priority ASC, updated_at DESC",
        )?;

        let rows = statement.query_map([], map_rule)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn create_rule(&self, payload: RulePayload) -> AppResult<Rule> {
        validate_rule_payload(&payload)?;
        let connection = self.database.open()?;
        let source_directory = normalize_path(&payload.source_directory)?;
        let now = Utc::now().to_rfc3339();
        let conditions_json = serde_json::to_string(&payload.conditions)?;
        let actions_json = serde_json::to_string(&payload.actions)?;

        connection.execute(
            "INSERT INTO rules (name, is_active, source_directory, priority, require_delete_confirmation, conditions_json, actions_json, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                payload.name,
                payload.is_active as i64,
                source_directory.to_string_lossy().to_string(),
                payload.priority,
                payload.require_delete_confirmation as i64,
                conditions_json,
                actions_json,
                now,
                now,
            ],
        )?;

        self.get_rule(connection.last_insert_rowid())
    }

    pub fn update_rule(&self, rule_id: i64, payload: RulePayload) -> AppResult<Rule> {
        validate_rule_payload(&payload)?;
        let connection = self.database.open()?;
        let source_directory = normalize_path(&payload.source_directory)?;
        let now = Utc::now().to_rfc3339();

        connection.execute(
            "UPDATE rules
             SET name = ?1,
                 is_active = ?2,
                 source_directory = ?3,
                 priority = ?4,
                 require_delete_confirmation = ?5,
                 conditions_json = ?6,
                 actions_json = ?7,
                 updated_at = ?8
             WHERE id = ?9",
            params![
                payload.name,
                payload.is_active as i64,
                source_directory.to_string_lossy().to_string(),
                payload.priority,
                payload.require_delete_confirmation as i64,
                serde_json::to_string(&payload.conditions)?,
                serde_json::to_string(&payload.actions)?,
                now,
                rule_id,
            ],
        )?;

        self.get_rule(rule_id)
    }

    pub fn delete_rule(&self, rule_id: i64) -> AppResult<()> {
        let connection = self.database.open()?;
        connection.execute("DELETE FROM rules WHERE id = ?1", params![rule_id])?;
        Ok(())
    }

    pub fn set_rule_active(&self, rule_id: i64, is_active: bool) -> AppResult<Rule> {
        let connection = self.database.open()?;
        connection.execute(
            "UPDATE rules SET is_active = ?1, updated_at = ?2 WHERE id = ?3",
            params![is_active as i64, Utc::now().to_rfc3339(), rule_id],
        )?;
        self.get_rule(rule_id)
    }

    pub fn get_rule(&self, rule_id: i64) -> AppResult<Rule> {
        let connection = self.database.open()?;
        connection
            .query_row(
                "SELECT id, name, is_active, source_directory, priority, require_delete_confirmation, conditions_json, actions_json, created_at, updated_at
                 FROM rules
                 WHERE id = ?1",
                params![rule_id],
                map_rule,
            )
            .map_err(Into::into)
    }

    pub fn list_logs(&self, limit: usize) -> AppResult<Vec<LogEntry>> {
        let connection = self.database.open()?;
        let mut statement = connection.prepare(
            "SELECT id, timestamp, rule_id, rule_name, original_path, new_path, action_type, status, message, trigger
             FROM logs
             ORDER BY timestamp DESC
             LIMIT ?1",
        )?;

        let rows = statement.query_map(params![limit as i64], |row| {
            let status: String = row.get(7)?;
            let trigger: String = row.get(9)?;

            Ok(LogEntry {
                id: row.get(0)?,
                timestamp: row.get(1)?,
                rule_id: row.get(2)?,
                rule_name: row.get(3)?,
                original_path: PathBuf::from(row.get::<_, String>(4)?),
                new_path: row.get::<_, Option<String>>(5)?.map(PathBuf::from),
                action_type: row.get(6)?,
                status: parse_log_status(&status),
                message: row.get(8)?,
                trigger: parse_trigger_kind(&trigger),
            })
        })?;

        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn insert_log(&self, log: &LogDraft) -> AppResult<()> {
        let connection = self.database.open()?;
        connection.execute(
            "INSERT INTO logs (timestamp, rule_id, rule_name, original_path, new_path, action_type, status, message, trigger)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                log.timestamp,
                log.rule_id,
                log.rule_name,
                log.original_path.to_string_lossy().to_string(),
                log.new_path
                    .as_ref()
                    .map(|path| path.to_string_lossy().to_string()),
                log.action_type,
                match log.status {
                    LogStatus::Success => "success",
                    LogStatus::Error => "error",
                    LogStatus::Skipped => "skipped",
                },
                log.message,
                match log.trigger {
                    TriggerKind::WatchEvent => "watch_event",
                    TriggerKind::ManualScan => "manual_scan",
                },
            ],
        )?;
        Ok(())
    }

    pub fn active_rules_for_source(&self, source_directory: &Path) -> AppResult<Vec<Rule>> {
        let source_directory = normalize_path(source_directory)?;
        let connection = self.database.open()?;
        let mut statement = connection.prepare(
            "SELECT id, name, is_active, source_directory, priority, require_delete_confirmation, conditions_json, actions_json, created_at, updated_at
             FROM rules
             WHERE is_active = 1 AND source_directory = ?1
             ORDER BY priority ASC, updated_at DESC",
        )?;

        let rows = statement.query_map(params![source_directory.to_string_lossy().to_string()], map_rule)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn active_rule_count(&self) -> AppResult<usize> {
        let connection = self.database.open()?;
        let count = connection.query_row(
            "SELECT COUNT(*) FROM rules WHERE is_active = 1",
            [],
            |row| row.get::<_, i64>(0),
        )?;
        Ok(count as usize)
    }

    pub fn watched_directories(&self) -> AppResult<Vec<PathBuf>> {
        let connection = self.database.open()?;
        let mut statement = connection.prepare(
            "SELECT DISTINCT source_directory
             FROM rules
             WHERE is_active = 1
             ORDER BY source_directory ASC",
        )?;

        let rows = statement.query_map([], |row| row.get::<_, String>(0).map(PathBuf::from))?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn set_watch_mode_enabled(&self, enabled: bool) -> AppResult<()> {
        let connection = self.database.open()?;
        connection.execute(
            "INSERT INTO settings (key, value) VALUES ('watch_mode_enabled', ?1)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![if enabled { "true" } else { "false" }],
        )?;
        Ok(())
    }

    pub fn watch_mode_enabled(&self) -> AppResult<bool> {
        let connection = self.database.open()?;
        let value = connection
            .query_row(
                "SELECT value FROM settings WHERE key = 'watch_mode_enabled'",
                [],
                |row| row.get::<_, String>(0),
            )
            .optional()?
            .unwrap_or_else(|| "false".into());

        Ok(value == "true")
    }
}

fn validate_rule_payload(payload: &RulePayload) -> AppResult<()> {
    if payload.name.trim().is_empty() {
        return Err(AppError::Validation("rule name is required".into()));
    }

    if payload.conditions.is_empty() {
        return Err(AppError::Validation(
            "at least one condition is required for a rule".into(),
        ));
    }

    if payload.actions.is_empty() {
        return Err(AppError::Validation(
            "at least one action is required for a rule".into(),
        ));
    }

    let source_directory = normalize_path(&payload.source_directory)?;
    if !source_directory.exists() || !source_directory.is_dir() {
        return Err(AppError::Validation(
            "source directory must exist and be a folder".into(),
        ));
    }

    let has_delete = payload.actions.iter().any(|action| matches!(action, Action::Delete));
    if has_delete && !payload.require_delete_confirmation {
        return Err(AppError::Validation(
            "delete rules require the delete confirmation toggle".into(),
        ));
    }

    Ok(())
}

fn map_rule(row: &Row<'_>) -> Result<Rule, rusqlite::Error> {
    let conditions_json: String = row.get(6)?;
    let actions_json: String = row.get(7)?;

    Ok(Rule {
        id: row.get(0)?,
        name: row.get(1)?,
        is_active: row.get::<_, i64>(2)? == 1,
        source_directory: PathBuf::from(row.get::<_, String>(3)?),
        priority: row.get(4)?,
        require_delete_confirmation: row.get::<_, i64>(5)? == 1,
        conditions: serde_json::from_str(&conditions_json).map_err(serde_error)?,
        actions: serde_json::from_str(&actions_json).map_err(serde_error)?,
        created_at: row.get(8)?,
        updated_at: row.get(9)?,
    })
}

fn serde_error(error: serde_json::Error) -> rusqlite::Error {
    rusqlite::Error::FromSqlConversionFailure(
        0,
        rusqlite::types::Type::Text,
        Box::new(error),
    )
}

fn parse_log_status(value: &str) -> LogStatus {
    match value {
        "success" => LogStatus::Success,
        "skipped" => LogStatus::Skipped,
        _ => LogStatus::Error,
    }
}

fn parse_trigger_kind(value: &str) -> TriggerKind {
    match value {
        "manual_scan" => TriggerKind::ManualScan,
        _ => TriggerKind::WatchEvent,
    }
}

#[cfg(test)]
mod tests {
    use tempfile::tempdir;

    use crate::models::{Action, Condition, RulePayload};

    use super::Repository;

    #[test]
    fn persists_rules_and_logs() {
        let temp = tempdir().unwrap();
        let source = temp.path().join("Downloads");
        std::fs::create_dir_all(&source).unwrap();

        let repo = Repository::new(temp.path().join("sweep.sqlite"));
        repo.initialize().unwrap();

        let rule = repo
            .create_rule(RulePayload {
                name: "Videos".into(),
                is_active: true,
                source_directory: source.clone(),
                priority: 10,
                require_delete_confirmation: false,
                conditions: vec![Condition::ExtensionEquals("mp4".into())],
                actions: vec![Action::MoveTo(temp.path().join("Videos"))],
            })
            .unwrap();

        assert_eq!(rule.source_directory, source.canonicalize().unwrap());
        assert_eq!(repo.list_rules().unwrap().len(), 1);
        assert_eq!(repo.active_rules_for_source(&source).unwrap().len(), 1);
    }
}
