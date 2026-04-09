# Sweep

Sweep is an Ubuntu-first desktop file automator built with Tauri 2, Rust, React, TypeScript, Tailwind, and SQLite.

## What It Does

- Build no-code file rules with AND-based conditions and ordered actions.
- Run in watch mode from the tray to process matching files as they arrive.
- Preview manual batch scans before execution, then run them with live progress events.
- Keep a SQLite-backed audit trail of every successful and failed action.

## v1 Features

- Rule CRUD with priorities, active/inactive state, and source-folder ownership.
- Supported conditions: extension, name contains, name starts with, regex, size thresholds, modified-before-days.
- Supported actions: move, copy, rename with `{stem}` / `{ext}` / `{date}`, and delete with an explicit safety toggle.
- Linux-first platform file operations isolated behind Rust traits for future Windows support.

## Commands

```bash
npm install
npm run tauri dev
```

```bash
npm run build
npm test
cd src-tauri && cargo test
```

## Project Shape

- `src/`: React app, routes, rule builder, scan UI, history view, and frontend tests.
- `src-tauri/src/`: Rust engine modules for models, SQLite persistence, scanning, execution, routing, watching, and IPC.
- `src-tauri/tauri.conf.json`: Tauri desktop configuration for the main window.
