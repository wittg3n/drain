//! drain — Tauri v2 shell.
//!
//! This file is the seam between the React interface and a real download
//! engine. The interface (src/engine/types.ts) defines the entire
//! vocabulary the UI speaks to an engine: `EngineAction`. A real
//! implementation lives behind that contract — the UI never talks to
//! the network directly.
//!
//! The reference commands below sketch the shape of a Rust-backed
//! engine. They are deliberately unimplemented; the shipped prototype
//! runs the in-browser `SimulatedDownloadEngine` instead, so the
//! interface can be evaluated without a network layer.

mod windows;
use serde::{Deserialize, Serialize};
use tauri::Manager;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineItemSnapshot {
    pub id: String,
    pub url: String,
    pub name: String,
    pub destination: String,
    pub status: String, // "downloading" | "queued" | "paused" | "failed" | "completed"
    pub size: u64,
    pub downloaded: u64,
    pub speed: f64,
    pub speed_limit: Option<f64>,
    pub priority: String, // "high" | "normal" | "low"
    pub scheduled_at: Option<i64>,
    pub added_at: i64,
    pub completed_at: Option<i64>,
    pub error: Option<String>,
    pub resumable: bool,
    pub retries: u32,
    pub transient: bool,
    pub portions: Vec<f64>,
    pub portion_count: u32,
}

/// Mirror of the front-end `EngineAction` union. The UI dispatches these;
/// the engine applies them and emits a fresh snapshot through an event.
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum EngineAction {
    Add { urls: Vec<String>, options: serde_json::Value },
    Pause { id: String },
    Resume { id: String },
    Cancel { id: String },
    Retry { id: String },
    PauseAll,
    ResumeAll,
    ReorderQueue { id: String, before_id: Option<String> },
    SetPriority { id: String, priority: String },
    SetSpeedLimit { id: String, limit: Option<f64> },
    Rename { id: String, name: String },
    SetDestination { id: String, destination: String },
    RemoveFromHistory { id: String },
    ClearCompleted,
    UpdateSettings { patch: serde_json::Value },
}

#[tauri::command]
fn engine_dispatch(_action: EngineAction) -> Result<(), String> {
    // TODO: forward to the real engine (reqwest range requests, tokio
    // task per active download, persisted state, OS notifications).
    Err("No engine backend is connected — the interface is running its simulated engine.".into())
}

#[tauri::command]
fn engine_snapshot() -> Result<Vec<EngineItemSnapshot>, String> {
    // TODO: return the engine's current state. The front end polls or
    // listens for an `engine://snapshot` event instead of calling this.
    Err("No engine backend is connected — the interface is running its simulated engine.".into())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            engine_dispatch, engine_snapshot, windows::open_transfer, windows::close_transfer,
            windows::downloads_directory, windows::choose_directory,
        ])
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                for (label, child) in window.webview_windows() {
                    if label.starts_with("transfer-") {
                        let _ = child.close();
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running drain");
}
