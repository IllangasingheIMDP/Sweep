use std::path::{Path, PathBuf};

use chrono::Local;

use crate::{
    error::{AppError, AppResult},
    evaluator::FileContext,
    models::{Action, LogDraft, LogStatus, Rule, TriggerKind},
    platform::{current, unsupported},
};

#[derive(Debug, Clone)]
pub struct RuleExecutionResult {
    pub success: bool,
    pub final_path: Option<PathBuf>,
    pub logs: Vec<LogDraft>,
}

pub fn execute_rule(path: &Path, rule: &Rule, trigger: TriggerKind) -> RuleExecutionResult {
    let file_ops = current();
    let timestamp = now_string();
    let context = match FileContext::from_path(path) {
        Ok(context) => context,
        Err(error) => {
            return RuleExecutionResult {
                success: false,
                final_path: None,
                logs: vec![build_log(
                    &timestamp,
                    Some(rule.id),
                    Some(rule.name.clone()),
                    path.to_path_buf(),
                    None,
                    "preflight".into(),
                    LogStatus::Error,
                    error.to_string(),
                    trigger,
                )],
            };
        }
    };

    let mut current_path = path.to_path_buf();
    let mut final_path = Some(current_path.clone());
    let mut success = true;
    let mut logs = Vec::new();

    for action in &rule.actions {
        let planned_destination = match planned_destination(&current_path, action, &context) {
            Ok(destination) => destination,
            Err(error) => {
                success = false;
                logs.push(build_log(
                    &timestamp,
                    Some(rule.id),
                    Some(rule.name.clone()),
                    current_path.clone(),
                    None,
                    action.kind().into(),
                    LogStatus::Error,
                    error.to_string(),
                    trigger.clone(),
                ));
                break;
            }
        };

        let outcome = match action {
            Action::MoveTo(_) => planned_destination
                .as_ref()
                .ok_or_else(|| AppError::Validation("move destination missing".into()))
                .and_then(|destination| file_ops.move_file(&current_path, destination)),
            Action::CopyTo(_) => planned_destination
                .as_ref()
                .ok_or_else(|| AppError::Validation("copy destination missing".into()))
                .and_then(|destination| file_ops.copy_file(&current_path, destination)),
            Action::RenameTo(_) => planned_destination
                .as_ref()
                .ok_or_else(|| AppError::Validation("rename destination missing".into()))
                .and_then(|destination| file_ops.move_file(&current_path, destination)),
            Action::Delete => file_ops.delete_file(&current_path),
            Action::SendToTrash => Err(unsupported("Send to Trash")),
            Action::ExtractArchive(_) => Err(unsupported("Archive extraction")),
        };

        match outcome {
            Ok(()) => {
                logs.push(build_log(
                    &timestamp,
                    Some(rule.id),
                    Some(rule.name.clone()),
                    current_path.clone(),
                    planned_destination.clone(),
                    action.kind().into(),
                    LogStatus::Success,
                    success_message(action, planned_destination.as_deref()),
                    trigger.clone(),
                ));

                match action {
                    Action::MoveTo(_) | Action::RenameTo(_) => {
                        if let Some(destination) = planned_destination {
                            current_path = destination.clone();
                            final_path = Some(destination);
                        }
                    }
                    Action::Delete => {
                        final_path = None;
                        break;
                    }
                    Action::CopyTo(_) | Action::SendToTrash | Action::ExtractArchive(_) => {}
                }
            }
            Err(error) => {
                success = false;
                logs.push(build_log(
                    &timestamp,
                    Some(rule.id),
                    Some(rule.name.clone()),
                    current_path.clone(),
                    planned_destination.clone(),
                    action.kind().into(),
                    LogStatus::Error,
                    error.to_string(),
                    trigger.clone(),
                ));
                break;
            }
        }
    }

    RuleExecutionResult {
        success,
        final_path,
        logs,
    }
}

fn build_log(
    timestamp: &str,
    rule_id: Option<i64>,
    rule_name: Option<String>,
    original_path: PathBuf,
    new_path: Option<PathBuf>,
    action_type: String,
    status: LogStatus,
    message: String,
    trigger: TriggerKind,
) -> LogDraft {
    LogDraft {
        timestamp: timestamp.into(),
        rule_id,
        rule_name,
        original_path,
        new_path,
        action_type,
        status,
        message,
        trigger,
    }
}

fn success_message(action: &Action, destination: Option<&Path>) -> String {
    match action {
        Action::MoveTo(_) => format!(
            "Moved file to {}",
            destination
                .map(|path| path.display().to_string())
                .unwrap_or_else(|| "destination".into())
        ),
        Action::CopyTo(_) => format!(
            "Copied file to {}",
            destination
                .map(|path| path.display().to_string())
                .unwrap_or_else(|| "destination".into())
        ),
        Action::RenameTo(_) => format!(
            "Renamed file to {}",
            destination
                .and_then(|path| path.file_name())
                .map(|name| name.to_string_lossy().into_owned())
                .unwrap_or_else(|| "new name".into())
        ),
        Action::Delete => "Deleted file".into(),
        Action::SendToTrash => "Moved file to trash".into(),
        Action::ExtractArchive(_) => "Extracted archive".into(),
    }
}

pub fn planned_destination(
    current_path: &Path,
    action: &Action,
    context: &FileContext,
) -> AppResult<Option<PathBuf>> {
    match action {
        Action::MoveTo(directory) | Action::CopyTo(directory) => {
            let file_name = current_path
                .file_name()
                .ok_or_else(|| AppError::Validation("file name missing".into()))?;
            Ok(Some(resolve_conflict(directory.join(file_name))))
        }
        Action::RenameTo(template) => {
            let parent = current_path
                .parent()
                .ok_or_else(|| AppError::Validation("cannot rename path without parent".into()))?;
            let rendered = render_template(template, context)?;
            Ok(Some(resolve_conflict(parent.join(rendered))))
        }
        Action::Delete => Ok(None),
        Action::SendToTrash => Err(unsupported("Send to Trash")),
        Action::ExtractArchive(_) => Err(unsupported("Archive extraction")),
    }
}

pub fn render_template(template: &str, context: &FileContext) -> AppResult<String> {
    let mut rendered = template
        .replace("{stem}", &context.stem)
        .replace("{ext}", &context.extension)
        .replace("{date}", &Local::now().format("%Y-%m-%d").to_string());

    if rendered.contains(std::path::MAIN_SEPARATOR) {
        return Err(AppError::Validation(
            "rename templates cannot include path separators".into(),
        ));
    }

    if rendered.trim().is_empty() {
        return Err(AppError::Validation("rename template resolved to an empty file name".into()));
    }

    if Path::new(&rendered).extension().is_none() && !context.extension.is_empty() {
        rendered.push('.');
        rendered.push_str(&context.extension);
    }

    Ok(rendered)
}

pub fn resolve_conflict(target: PathBuf) -> PathBuf {
    if !target.exists() {
        return target;
    }

    let parent = target.parent().map(Path::to_path_buf).unwrap_or_default();
    let stem = target
        .file_stem()
        .map(|stem| stem.to_string_lossy().into_owned())
        .unwrap_or_else(|| "file".into());
    let ext = target.extension().map(|ext| ext.to_string_lossy().into_owned());

    for index in 1..10_000 {
        let mut candidate_name = format!("{stem} ({index})");
        if let Some(ext) = &ext {
            candidate_name.push('.');
            candidate_name.push_str(ext);
        }

        let candidate = parent.join(candidate_name);
        if !candidate.exists() {
            return candidate;
        }
    }

    target
}

fn now_string() -> String {
    chrono::Utc::now().to_rfc3339()
}

#[cfg(test)]
mod tests {
    use std::fs;

    use tempfile::tempdir;

    use crate::evaluator::FileContext;

    use super::{render_template, resolve_conflict};

    #[test]
    fn rename_template_keeps_extension() {
        let temp = tempdir().unwrap();
        let path = temp.path().join("report.csv");
        fs::write(&path, b"content").unwrap();
        let context = FileContext::from_path(&path).unwrap();

        let rendered = render_template("archive-{date}", &context).unwrap();
        assert!(rendered.starts_with("archive-"));
        assert!(rendered.ends_with(".csv"));
    }

    #[test]
    fn resolve_conflict_adds_suffix() {
        let temp = tempdir().unwrap();
        let original = temp.path().join("movie.mp4");
        fs::write(&original, b"content").unwrap();

        let resolved = resolve_conflict(original.clone());
        assert_ne!(resolved, original);
        assert_eq!(
            resolved.file_name().unwrap().to_string_lossy(),
            "movie (1).mp4"
        );
    }
}
