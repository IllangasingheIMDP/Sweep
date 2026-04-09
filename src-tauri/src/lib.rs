mod db;
mod error;
mod evaluator;
mod executor;
mod ipc;
mod models;
mod platform;
mod repository;
mod router;
mod scanner;
mod util;
mod watcher;

use std::{collections::HashMap, sync::Arc};

use tauri::{
    menu::MenuBuilder,
    tray::TrayIconBuilder,
    App, AppHandle, Manager, State, WindowEvent,
};
use tokio::sync::Mutex;
use tokio_util::sync::CancellationToken;

use crate::{error::AppError, repository::Repository, watcher::WatcherManager};

pub type SharedAppState = Arc<AppState>;

pub struct AppState {
    pub repository: Arc<Repository>,
    pub watchers: Arc<WatcherManager>,
    manual_runs: Mutex<HashMap<String, CancellationToken>>,
}

impl AppState {
    fn new(repository: Arc<Repository>, watchers: Arc<WatcherManager>) -> Self {
        Self {
            repository,
            watchers,
            manual_runs: Mutex::new(HashMap::new()),
        }
    }

    pub async fn register_run(&self, run_id: String, token: CancellationToken) {
        self.manual_runs.lock().await.insert(run_id, token);
    }

    pub async fn cancel_run(&self, run_id: &str) -> bool {
        if let Some(token) = self.manual_runs.lock().await.get(run_id).cloned() {
            token.cancel();
            return true;
        }

        false
    }

    pub async fn remove_run(&self, run_id: &str) {
        self.manual_runs.lock().await.remove(run_id);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let repository = Arc::new(Repository::new(resolve_database_path(app.handle())?));
            repository.initialize()?;

            let watchers = Arc::new(WatcherManager::default());
            let state = Arc::new(AppState::new(repository.clone(), watchers.clone()));
            app.manage(state);

            build_tray(app)?;

            if repository.watch_mode_enabled()? {
                watchers.refresh(app.handle().clone(), repository)?;
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            ipc::list_rules,
            ipc::create_rule,
            ipc::update_rule,
            ipc::delete_rule,
            ipc::set_rule_active,
            ipc::list_logs,
            ipc::set_watch_mode,
            ipc::get_watch_status,
            ipc::preview_manual_scan,
            ipc::execute_manual_scan,
            ipc::cancel_manual_scan
        ])
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }

            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

fn resolve_database_path(app: &AppHandle) -> Result<std::path::PathBuf, AppError> {
    let mut app_data = app.path().app_data_dir().map_err(AppError::from)?;
    std::fs::create_dir_all(&app_data)?;
    app_data.push("sweep.sqlite");
    Ok(app_data)
}

fn build_tray(app: &App) -> Result<(), AppError> {
    let menu = MenuBuilder::new(app)
        .text("show", "Show Window")
        .text("watch_start", "Start Watch Mode")
        .text("watch_stop", "Stop Watch Mode")
        .separator()
        .text("quit", "Quit")
        .build()
        .map_err(AppError::from)?;

    let builder = TrayIconBuilder::new().menu(&menu).on_menu_event(|app, event| match event.id.as_ref() {
        "show" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }
        "watch_start" => {
            let state: State<'_, SharedAppState> = app.state();
            let _ = state.repository.set_watch_mode_enabled(true);
            let _ = state.watchers.refresh(app.clone(), state.repository.clone());
        }
        "watch_stop" => {
            let state: State<'_, SharedAppState> = app.state();
            let _ = state.repository.set_watch_mode_enabled(false);
            let _ = state.watchers.stop();
        }
        "quit" => {
            app.exit(0);
        }
        _ => {}
    });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder.icon(icon).build(app).map_err(AppError::from)?;
    } else {
        builder.build(app).map_err(AppError::from)?;
    }

    Ok(())
}
