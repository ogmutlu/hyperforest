use crate::atomic_file::atomic_write;
use std::{
    fs,
    io::ErrorKind,
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tauri::{Manager, State};

#[derive(Default)]
struct WorkspaceFile(Arc<Mutex<()>>);

fn workspace_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map(|directory| directory.join("workspace-v1.json"))
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn android_load_workspace(
    app: tauri::AppHandle,
    file: State<'_, WorkspaceFile>,
) -> Result<Option<String>, String> {
    let path = workspace_path(&app)?;
    let lock = Arc::clone(&file.0);
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = lock.lock().map_err(|error| error.to_string())?;
        match fs::read_to_string(path) {
            Ok(raw) => Ok(Some(raw)),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error.to_string()),
        }
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn android_save_workspace(
    app: tauri::AppHandle,
    file: State<'_, WorkspaceFile>,
    contents: String,
) -> Result<(), String> {
    let path = workspace_path(&app)?;
    let lock = Arc::clone(&file.0);
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = lock.lock().map_err(|error| error.to_string())?;
        fs::create_dir_all(path.parent().expect("workspace has a parent directory"))
            .map_err(|error| error.to_string())?;
        atomic_write(&path, contents.as_bytes())
    })
    .await
    .map_err(|error| error.to_string())?
}

pub fn run() {
    tauri::Builder::default()
        .manage(WorkspaceFile::default())
        .invoke_handler(tauri::generate_handler![
            android_load_workspace,
            android_save_workspace
        ])
        .run(tauri::generate_context!())
        .expect("Could not start hyperforest");
}
