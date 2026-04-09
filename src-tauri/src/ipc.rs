use std::{collections::HashSet, path::PathBuf, sync::Arc};

use tauri::{AppHandle, Emitter, State};
use tokio::{sync::Semaphore, task::JoinSet};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult},
    executor::execute_rule,
    models::{
        ExecuteManualScanRequest, ManualScanRequest, PreviewPlanItem, Rule, RulePayload, ScanFinished,
        ScanProgress, TriggerKind, WatchStatus,
    },
    scanner::build_preview,
    SharedAppState,
};

#[tauri::command]
pub async fn list_rules(state: State<'_, SharedAppState>) -> Result<Vec<Rule>, String> {
    let repository = state.repository.clone();
    tauri::async_runtime::spawn_blocking(move || repository.list_rules())
        .await
        .map_err(AppError::from)?
        .map_err(String::from)
}

#[tauri::command]
pub async fn create_rule(
    app: AppHandle,
    state: State<'_, SharedAppState>,
    payload: RulePayload,
) -> Result<Rule, String> {
    let repository = state.repository.clone();
    let rule = tauri::async_runtime::spawn_blocking(move || repository.create_rule(payload))
        .await
        .map_err(AppError::from)?
        .map_err(String::from)?;

    refresh_watchers_if_needed(app, state.inner().clone()).await?;
    Ok(rule)
}

#[tauri::command]
pub async fn update_rule(
    app: AppHandle,
    state: State<'_, SharedAppState>,
    rule_id: i64,
    payload: RulePayload,
) -> Result<Rule, String> {
    let repository = state.repository.clone();
    let rule = tauri::async_runtime::spawn_blocking(move || repository.update_rule(rule_id, payload))
        .await
        .map_err(AppError::from)?
        .map_err(String::from)?;

    refresh_watchers_if_needed(app, state.inner().clone()).await?;
    Ok(rule)
}

#[tauri::command]
pub async fn delete_rule(
    app: AppHandle,
    state: State<'_, SharedAppState>,
    rule_id: i64,
) -> Result<(), String> {
    let repository = state.repository.clone();
    tauri::async_runtime::spawn_blocking(move || repository.delete_rule(rule_id))
        .await
        .map_err(AppError::from)?
        .map_err(String::from)?;

    refresh_watchers_if_needed(app, state.inner().clone()).await?;
    Ok(())
}

#[tauri::command]
pub async fn set_rule_active(
    app: AppHandle,
    state: State<'_, SharedAppState>,
    rule_id: i64,
    is_active: bool,
) -> Result<Rule, String> {
    let repository = state.repository.clone();
    let rule = tauri::async_runtime::spawn_blocking(move || repository.set_rule_active(rule_id, is_active))
        .await
        .map_err(AppError::from)?
        .map_err(String::from)?;

    refresh_watchers_if_needed(app, state.inner().clone()).await?;
    Ok(rule)
}

#[tauri::command]
pub async fn list_logs(
    state: State<'_, SharedAppState>,
    limit: Option<usize>,
) -> Result<Vec<crate::models::LogEntry>, String> {
    let repository = state.repository.clone();
    let limit = limit.unwrap_or(250);
    tauri::async_runtime::spawn_blocking(move || repository.list_logs(limit))
        .await
        .map_err(AppError::from)?
        .map_err(String::from)
}

#[tauri::command]
pub async fn set_watch_mode(
    app: AppHandle,
    state: State<'_, SharedAppState>,
    enabled: bool,
) -> Result<WatchStatus, String> {
    let repository = state.repository.clone();
    tauri::async_runtime::spawn_blocking(move || repository.set_watch_mode_enabled(enabled))
        .await
        .map_err(AppError::from)?
        .map_err(String::from)?;

    if enabled {
        state
            .watchers
            .refresh(app, state.repository.clone())
            .map_err(String::from)
    } else {
        state.watchers.stop().map_err(String::from)?;
        state.watchers.status(&state.repository).map_err(String::from)
    }
}

#[tauri::command]
pub async fn get_watch_status(state: State<'_, SharedAppState>) -> Result<WatchStatus, String> {
    state.watchers.status(&state.repository).map_err(String::from)
}

#[tauri::command]
pub async fn preview_manual_scan(
    state: State<'_, SharedAppState>,
    request: ManualScanRequest,
) -> Result<crate::models::ManualScanPreview, String> {
    let repository = state.repository.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let available_rules = repository.active_rules_for_source(&request.folder_path)?;
        let selected_ids: HashSet<i64> = request.rule_ids.into_iter().collect();
        let rules = if selected_ids.is_empty() {
            available_rules
        } else {
            available_rules
                .into_iter()
                .filter(|rule| selected_ids.contains(&rule.id))
                .collect()
        };

        build_preview(&request.folder_path, &rules)
    })
    .await
    .map_err(AppError::from)?
    .map_err(String::from)
}

#[tauri::command]
pub async fn execute_manual_scan(
    app: AppHandle,
    state: State<'_, SharedAppState>,
    request: ExecuteManualScanRequest,
) -> Result<String, String> {
    let run_id = Uuid::new_v4().to_string();
    let token = CancellationToken::new();
    state.register_run(run_id.clone(), token.clone()).await;

    let app_handle = app.clone();
    let state = state.inner().clone();
    let spawned_run_id = run_id.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(error) = run_manual_scan(app_handle, state, token, spawned_run_id, request.items).await {
            let _ = app.emit(
                "engine-error",
                crate::models::EngineErrorEvent {
                    path: None,
                    message: error.to_string(),
                },
            );
        }
    });

    Ok(run_id)
}

#[tauri::command]
pub async fn cancel_manual_scan(
    state: State<'_, SharedAppState>,
    run_id: String,
) -> Result<bool, String> {
    Ok(state.cancel_run(&run_id).await)
}

async fn refresh_watchers_if_needed(app: AppHandle, state: SharedAppState) -> Result<(), String> {
    let repository = state.repository.clone();
    let enabled = tauri::async_runtime::spawn_blocking(move || repository.watch_mode_enabled())
        .await
        .map_err(AppError::from)?
        .map_err(Into::<String>::into)?;

    if enabled {
        state
            .watchers
            .refresh(app, state.repository.clone())
            .map_err(String::from)?;
    }

    Ok(())
}

async fn run_manual_scan(
    app: AppHandle,
    state: SharedAppState,
    token: CancellationToken,
    run_id: String,
    items: Vec<PreviewPlanItem>,
) -> AppResult<()> {
    let total = items.len();
    let initial = ScanProgress {
        run_id: run_id.clone(),
        phase: "executing".into(),
        total,
        processed: 0,
        matched: total,
        succeeded: 0,
        failed: 0,
        skipped: 0,
        current_path: None,
    };
    let _ = app.emit("scan-progress", initial);

    let semaphore = Arc::new(Semaphore::new(4));
    let mut join_set = JoinSet::new();

    for item in items {
        let permit = semaphore.clone().acquire_owned().await.map_err(|error| {
            AppError::Tauri(format!("failed to acquire scan worker permit: {error}"))
        })?;
        let repository = state.repository.clone();
        let token = token.clone();

        join_set.spawn(async move {
            let _permit = permit;
            if token.is_cancelled() {
                return Ok(WorkerOutcome::Skipped(item.path));
            }

            tauri::async_runtime::spawn_blocking(move || execute_preview_item(repository, item))
                .await
                .map_err(AppError::from)?
        });
    }

    let mut processed = 0usize;
    let mut succeeded = 0usize;
    let mut failed = 0usize;
    let mut skipped = 0usize;

    while let Some(result) = join_set.join_next().await {
        let outcome = match result {
            Ok(Ok(outcome)) => outcome,
            Ok(Err(error)) => WorkerOutcome::Failed(None, error.to_string()),
            Err(error) => WorkerOutcome::Failed(None, error.to_string()),
        };

        processed += 1;
        match &outcome {
            WorkerOutcome::Success(path) => {
                succeeded += 1;
                emit_progress(&app, &run_id, total, processed, total, succeeded, failed, skipped, Some(path.clone()));
            }
            WorkerOutcome::Failed(path, message) => {
                failed += 1;
                emit_progress(&app, &run_id, total, processed, total, succeeded, failed, skipped, path.clone());
                if path.is_none() {
                    let _ = app.emit(
                        "engine-error",
                        crate::models::EngineErrorEvent {
                            path: None,
                            message: message.clone(),
                        },
                    );
                }
            }
            WorkerOutcome::Skipped(path) => {
                skipped += 1;
                emit_progress(&app, &run_id, total, processed, total, succeeded, failed, skipped, Some(path.clone()));
            }
        }
    }

    let finished = ScanFinished {
        run_id: run_id.clone(),
        status: if token.is_cancelled() {
            "cancelled".into()
        } else if failed > 0 {
            "completed_with_errors".into()
        } else {
            "completed".into()
        },
        total,
        processed,
        matched: total,
        succeeded,
        failed,
        skipped,
    };

    let _ = app.emit("scan-finished", finished);
    state.remove_run(&run_id).await;
    Ok(())
}

fn emit_progress(
    app: &AppHandle,
    run_id: &str,
    total: usize,
    processed: usize,
    matched: usize,
    succeeded: usize,
    failed: usize,
    skipped: usize,
    current_path: Option<PathBuf>,
) {
    let _ = app.emit(
        "scan-progress",
        ScanProgress {
            run_id: run_id.into(),
            phase: "executing".into(),
            total,
            processed,
            matched,
            succeeded,
            failed,
            skipped,
            current_path,
        },
    );
}

fn execute_preview_item(repository: Arc<crate::repository::Repository>, item: PreviewPlanItem) -> AppResult<WorkerOutcome> {
    let rule = Rule {
        id: item.rule_id,
        name: item.rule_name,
        is_active: true,
        source_directory: item
            .path
            .parent()
            .map(PathBuf::from)
            .unwrap_or_default(),
        priority: 0,
        require_delete_confirmation: item.actions.iter().any(|action| matches!(action, crate::models::Action::Delete)),
        conditions: Vec::new(),
        actions: item.actions,
        created_at: String::new(),
        updated_at: String::new(),
    };

    let result = execute_rule(&item.path, &rule, TriggerKind::ManualScan);
    for log in &result.logs {
        repository.insert_log(log)?;
    }

    Ok(if result.success {
        WorkerOutcome::Success(result.final_path.unwrap_or(item.path))
    } else {
        let message = result
            .logs
            .last()
            .map(|log| log.message.clone())
            .unwrap_or_else(|| "file processing failed".into());
        WorkerOutcome::Failed(Some(item.path), message)
    })
}

enum WorkerOutcome {
    Success(PathBuf),
    Failed(Option<PathBuf>, String),
    Skipped(PathBuf),
}
