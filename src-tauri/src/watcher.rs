use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    thread,
    time::{Duration, SystemTime},
};

use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use tauri::{AppHandle, Emitter};
use tokio::time::sleep;

use crate::{
    error::{AppError, AppResult},
    models::{EngineErrorEvent, TriggerKind, WatchActivity, WatchStatus},
    repository::Repository,
    router::route_and_execute,
};

#[derive(Default)]
struct WatcherState {
    enabled: bool,
    watchers: Vec<RecommendedWatcher>,
    watched_directories: Vec<PathBuf>,
}

#[derive(Default)]
pub struct WatcherManager {
    state: Mutex<WatcherState>,
    pending: Mutex<HashMap<PathBuf, u64>>,
}

impl WatcherManager {
    pub fn status(&self, repository: &Repository) -> AppResult<WatchStatus> {
        let state = self
            .state
            .lock()
            .map_err(|_| AppError::Tauri("watcher state was poisoned".into()))?;

        Ok(WatchStatus {
            enabled: state.enabled,
            watched_directories: state.watched_directories.clone(),
            active_rule_count: repository.active_rule_count()?,
        })
    }

    pub fn stop(&self) -> AppResult<()> {
        let mut state = self
            .state
            .lock()
            .map_err(|_| AppError::Tauri("watcher state was poisoned".into()))?;
        state.watchers.clear();
        state.watched_directories.clear();
        state.enabled = false;
        self.pending
            .lock()
            .map_err(|_| AppError::Tauri("watcher queue was poisoned".into()))?
            .clear();
        Ok(())
    }

    pub fn refresh(self: &Arc<Self>, app: AppHandle, repository: Arc<Repository>) -> AppResult<WatchStatus> {
        if !repository.watch_mode_enabled()? {
            self.stop()?;
            return self.status(&repository);
        }

        let watched_directories = repository.watched_directories()?;
        let mut watchers = Vec::with_capacity(watched_directories.len());

        for root in &watched_directories {
            let manager = Arc::clone(self);
            let repository = Arc::clone(&repository);
            let app_handle = app.clone();
            let root_path = root.clone();

            let mut watcher = notify::recommended_watcher(move |event| {
                manager.handle_notify_event(event, root_path.clone(), app_handle.clone(), Arc::clone(&repository));
            })?;

            watcher.watch(root, RecursiveMode::Recursive)?;
            watchers.push(watcher);
        }

        let mut state = self
            .state
            .lock()
            .map_err(|_| AppError::Tauri("watcher state was poisoned".into()))?;
        state.enabled = true;
        state.watchers = watchers;
        state.watched_directories = watched_directories;
        drop(state);

        self.status(&repository)
    }

    fn handle_notify_event(
        self: &Arc<Self>,
        event: Result<Event, notify::Error>,
        root_path: PathBuf,
        app: AppHandle,
        repository: Arc<Repository>,
    ) {
        match event {
            Ok(event) if is_processable_event(&event.kind) => {
                for path in event.paths {
                    self.schedule_processing(path, root_path.clone(), app.clone(), Arc::clone(&repository));
                }
            }
            Ok(_) => {}
            Err(error) => emit_engine_error(&app, None, error.to_string()),
        }
    }

    fn schedule_processing(
        self: &Arc<Self>,
        path: PathBuf,
        root_path: PathBuf,
        app: AppHandle,
        repository: Arc<Repository>,
    ) {
        let generation = {
            let mut pending = match self.pending.lock() {
                Ok(pending) => pending,
                Err(_) => {
                    emit_engine_error(&app, Some(path), "watcher queue was poisoned".into());
                    return;
                }
            };

            let entry = pending.entry(path.clone()).or_insert(0);
            *entry += 1;
            *entry
        };

        let manager = Arc::clone(self);
        tauri::async_runtime::spawn(async move {
            sleep(Duration::from_millis(850)).await;

            let should_process = manager
                .pending
                .lock()
                .ok()
                .and_then(|pending| pending.get(&path).copied())
                .map(|current| current == generation)
                .unwrap_or(false);

            if !should_process {
                return;
            }

            let app_handle = app.clone();
            let repository = Arc::clone(&repository);
            let worker_path = path.clone();
            let result = tauri::async_runtime::spawn_blocking(move || -> AppResult<Option<WatchActivity>> {
                if !wait_until_stable(&worker_path)? {
                    return Ok(None);
                }

                let rules = repository.active_rules_for_source(&root_path)?;
                if let Some((rule, execution)) =
                    route_and_execute(&worker_path, &rules, TriggerKind::WatchEvent)?
                {
                    for log in &execution.logs {
                        repository.insert_log(log)?;
                    }

                    let status = if execution.success { "success" } else { "error" };
                    let message = execution
                        .logs
                        .last()
                        .map(|log| log.message.clone())
                        .unwrap_or_else(|| "processed file".into());

                    return Ok(Some(WatchActivity {
                        rule_id: rule.id,
                        path: worker_path.clone(),
                        status: status.into(),
                        message,
                    }));
                }

                Ok(None)
            })
            .await;

            match result {
                Ok(Ok(Some(activity))) => {
                    let _ = app_handle.emit("watch-activity", activity);
                }
                Ok(Ok(None)) => {}
                Ok(Err(error)) => emit_engine_error(&app_handle, Some(path.clone()), error.to_string()),
                Err(error) => emit_engine_error(&app_handle, Some(path.clone()), error.to_string()),
            }

            if let Ok(mut pending) = manager.pending.lock() {
                pending.remove(&path);
            }
        });
    }
}

fn is_processable_event(kind: &EventKind) -> bool {
    matches!(
        kind,
        EventKind::Create(_)
            | EventKind::Modify(_)
            | EventKind::Any
    )
}

fn wait_until_stable(path: &Path) -> AppResult<bool> {
    let mut previous: Option<(u64, SystemTime)> = None;

    for _ in 0..6 {
        if !path.exists() {
            thread::sleep(Duration::from_millis(250));
            continue;
        }

        let metadata = match std::fs::metadata(path) {
            Ok(metadata) if metadata.is_file() => metadata,
            Ok(_) => return Ok(false),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                thread::sleep(Duration::from_millis(250));
                continue;
            }
            Err(error) => return Err(error.into()),
        };

        let snapshot = (metadata.len(), metadata.modified()?);
        if previous == Some(snapshot) {
            return Ok(true);
        }

        previous = Some(snapshot);
        thread::sleep(Duration::from_millis(300));
    }

    Ok(previous.is_some())
}

fn emit_engine_error(app: &AppHandle, path: Option<PathBuf>, message: String) {
    let payload = EngineErrorEvent { path, message };
    let _ = app.emit("engine-error", payload);
}
