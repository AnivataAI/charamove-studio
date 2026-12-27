//! Bringing the studio itself up to date.
//!
//! Where a newer version is told of, and the key its installers are signed with, are in `tauri.conf.json`
//! (`plugins.updater`); while no place is named there, the page says nothing of updates. What is downloaded
//! is taken only when it is signed with that key for the very version that was told of, and nothing of the
//! studio is replaced before the user has it opened again.
//!
//! What goes wrong is told by a short code (`update-…`) the page has words for.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::Serialize;
use tauri::ipc::Channel;
use tauri::{AppHandle, State};
use tauri_plugin_updater::{Error, Update, UpdaterExt};

use crate::Animations;

/// How long the place may take to answer. (Not for the download, which takes as long as it takes.)
const PATIENCE: Duration = Duration::from_secs(20);

/// The newer version that was told of, and its installer once that is here.
#[derive(Default)]
pub struct Updates(Mutex<Known>);

#[derive(Default)]
struct Known {
    found: Option<Update>,
    taken: Option<(Update, Vec<u8>)>,
}

#[derive(Serialize)]
#[serde(tag = "state", rename_all = "lowercase")]
pub enum Looked {
    /// This build is told of none.
    Unset,
    Newest,
    There { version: String, notes: String },
}

fn code(error: &Error) -> &'static str {
    match error {
        Error::Minisign(_) | Error::Base64(_) | Error::SignatureUtf8(_) | Error::SignedVersionMismatch { .. } | Error::MissingSignedVersion => "update-unsigned",
        Error::Reqwest(_) | Error::Network(_) | Error::ReleaseNotFound => "update-unreachable",
        Error::TargetNotFound(_) | Error::TargetsNotFound(_) => "update-not-here",
        _ => "update-failed",
    }
}

fn told(error: Error) -> String {
    eprintln!("updating: {error}");
    code(&error).into()
}

#[tauri::command]
pub async fn update_look(app: AppHandle, updates: State<'_, Updates>, animations: State<'_, Arc<Animations>>) -> Result<Looked, String> {
    // On Windows, before the installer is started. Not Tauri's own clearing up: should it not start, this studio goes
    // on, and must be seen and be the only one.
    let animations = Arc::clone(&animations);
    let updater = match app.updater_builder().timeout(PATIENCE).on_before_exit(move || animations.abandon()).build() {
        Ok(updater) => updater,
        Err(Error::EmptyEndpoints) => return Ok(Looked::Unset),
        Err(error) => return Err(told(error)),
    };
    let found = updater.check().await.map_err(told)?;
    let looked = match &found {
        None => Looked::Newest,
        Some(update) => Looked::There { version: update.version.clone(), notes: update.body.clone().unwrap_or_default() },
    };
    updates.0.lock().unwrap().found = found;
    Ok(looked)
}

/// Downloads the installer of the version found, telling how much of it is here (0–1), and gives which it is.
#[tauri::command]
pub async fn update_take(updates: State<'_, Updates>, share: Channel<f64>) -> Result<String, String> {
    let mut update = updates.0.lock().unwrap().found.clone().ok_or("update-failed")?;
    update.timeout = None;
    let (mut here, mut said) = (0, 0.0);
    let bytes = update
        .download(
            |length, whole| {
                here += length;
                let Some(whole) = whole.filter(|whole| *whole > 0) else { return };
                let now = here as f64 / whole as f64;
                if now - said >= 0.01 {
                    said = now;
                    let _ = share.send(now);
                }
            },
            || {},
        )
        .await
        .map_err(told)?;
    let version = update.version.clone();
    updates.0.lock().unwrap().taken = Some((update, bytes));
    Ok(version)
}

/// Puts the version downloaded in this one's place. On Windows this program ends with that, and the installer opens
/// the new one.
#[tauri::command]
pub async fn update_place(updates: State<'_, Updates>) -> Result<(), String> {
    let (update, bytes) = updates.0.lock().unwrap().taken.take().ok_or("update-failed")?;
    let done = tauri::async_runtime::spawn_blocking(move || {
        let done = update.install(&bytes);
        (done, update, bytes)
    });
    let (done, update, bytes) = done.await.map_err(|error| error.to_string())?;
    if let Err(error) = done {
        updates.0.lock().unwrap().taken = Some((update, bytes));
        eprintln!("updating: {error}");
        return Err("update-place".into());
    }
    Ok(())
}

/// Opens what was put in this one's place.
#[tauri::command]
pub fn update_open(app: AppHandle) {
    app.request_restart();
}
