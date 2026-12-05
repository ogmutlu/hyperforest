#[cfg(feature = "benchmark")]
use crate::benchmark;
use crate::{archive, backups, hiper, resource, store, tray};
use std::{
    path::{Path, PathBuf},
    sync::Mutex,
};
use store::{Loaded, Save, Store};
use tauri::{Manager, State};
use tray::show_window;

#[tauri::command]
async fn desktop_show_window(app: tauri::AppHandle) {
    show_window(&app);
}
#[tauri::command]
async fn desktop_open_widget(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(tray::WIDGET_LABEL) {
        window.unminimize().map_err(|error| error.to_string())?;
        return window.set_focus().map_err(|error| error.to_string());
    }
    tauri::WebviewWindowBuilder::new(
        &app,
        tray::WIDGET_LABEL,
        tauri::WebviewUrl::App("index.html".into()),
    )
    .title("Hyperforest Focus Widget")
    .inner_size(340.0, 164.0)
    .resizable(false)
    .build()
    .map_err(|error| error.to_string())?;
    Ok(())
}

#[tauri::command]
async fn desktop_widget_action(window: tauri::WebviewWindow, action: String) -> Result<(), String> {
    use tauri::Emitter;

    if window.label() != tray::WIDGET_LABEL {
        return Err("This action requires the focus widget.".into());
    }
    match action.as_str() {
        "open" => show_window(window.app_handle()),
        "toggle-focus" | "finish" => window
            .emit_to("main", "hyperforest-tray-action", action)
            .map_err(|error| error.to_string())?,
        _ => return Err("Unknown focus widget action.".into()),
    }
    Ok(())
}

#[tauri::command]
async fn desktop_quit(app: tauri::AppHandle) {
    app.exit(0);
}
const NOTIFICATION_ICON_PNG: &[u8] = include_bytes!("../icons/128x128.png");

fn resolve_notification_icon(app: &tauri::AppHandle) -> String {
    if let Ok(cache_dir) = app.path().app_cache_dir() {
        let icon_path = cache_dir.join("notification-icon.png");
        if icon_path.exists()
            || (std::fs::create_dir_all(&cache_dir).is_ok()
                && std::fs::write(&icon_path, NOTIFICATION_ICON_PNG).is_ok())
        {
            return icon_path.to_string_lossy().into_owned();
        }
    }
    let system_icon = Path::new("/usr/share/icons/hicolor/128x128/apps/hyperforest.png");
    if system_icon.exists() {
        return system_icon.to_string_lossy().into_owned();
    }
    "hyperforest".into()
}

#[tauri::command]
async fn desktop_notify(app: tauri::AppHandle, title: String, body: String) {
    let title: String = title.chars().take(160).collect();
    let body: String = body.chars().take(320).collect();
    let icon = resolve_notification_icon(&app);
    std::thread::spawn(move || {
        let sent = std::process::Command::new("notify-send")
            .args(["-a", "hyperforest", "-i", &icon, "--", &title, &body])
            .status()
            .is_ok_and(|status| status.success());
        if !sent {
            // Fallback to Freedesktop Notifications over D-Bus via gdbus (ships with GLib/GTK).
            let escaped_icon = icon.replace('\\', "\\\\").replace('\'', "\\'");
            let hints =
                format!("{{'image-path': <'{escaped_icon}'>, 'desktop-entry': <'hyperforest'>}}");
            let _ = std::process::Command::new("gdbus")
                .args([
                    "call",
                    "--session",
                    "--dest",
                    "org.freedesktop.Notifications",
                    "--object-path",
                    "/org/freedesktop/Notifications",
                    "--method",
                    "org.freedesktop.Notifications.Notify",
                    "hyperforest",
                    "0",
                    &icon,
                    &title,
                    &body,
                    "[]",
                    &hints,
                    "5000",
                ])
                .status();
        }
    });
}
struct Desktop {
    store: Mutex<Option<Store>>,
    config: PathBuf,
}

#[tauri::command]
async fn desktop_load(state: State<'_, Desktop>) -> Result<Option<Loaded>, String> {
    let mut current = state.store.lock().map_err(|error| error.to_string())?;
    if current.is_none() && state.config.exists() {
        let path = std::fs::read_to_string(&state.config).map_err(|error| error.to_string())?;
        *current = Some(Store::open(PathBuf::from(path))?);
    }
    Ok(current.as_ref().map(Store::loaded))
}
#[tauri::command]
async fn desktop_select(directory: String, state: State<'_, Desktop>) -> Result<Loaded, String> {
    let mut current = state.store.lock().map_err(|error| error.to_string())?;
    let requested = PathBuf::from(&directory);
    let requested = std::fs::canonicalize(&requested).unwrap_or(requested);
    if current
        .as_ref()
        .is_some_and(|store| store.directory == requested)
    {
        return Ok(current.as_ref().unwrap().loaded());
    }
    let store = Store::open(requested)?;
    store::atomic_write(&state.config, store.directory.to_string_lossy().as_bytes())?;
    let loaded = store.loaded();
    *current = Some(store);
    Ok(loaded)
}
#[tauri::command]
async fn desktop_save(
    directory: String,
    request: Save,
    state: State<'_, Desktop>,
) -> Result<Loaded, String> {
    let mut current = state.store.lock().map_err(|error| error.to_string())?;
    let store = current.as_mut().ok_or("Choose a data directory first.")?;
    if store.directory != Path::new(&directory) {
        return Err("The selected data directory changed. Reload before saving.".into());
    }
    let settings_error =
        match backups::Settings::load(&state.config.with_file_name("backup-settings.json")) {
            Ok(settings) => {
                store.backup_settings = settings;
                None
            }
            Err(error) => {
                // A backup preference error must never prevent saving current work.
                store.backup_settings.enabled = false;
                Some(format!("Could not read backup settings: {error}"))
            }
        };
    let mut loaded = store.save(request)?;
    if let Some(error) = settings_error {
        loaded.backup_error = Some(match loaded.backup_error {
            Some(other) => format!("{other}; {error}"),
            None => error,
        });
    }
    Ok(loaded)
}
#[tauri::command]
async fn desktop_pending_sessions(
    directory: String,
    state: State<'_, Desktop>,
) -> Result<Vec<hiper::PendingSession>, String> {
    let current = state.store.lock().map_err(|error| error.to_string())?;
    let store = current.as_ref().ok_or("Choose a data directory first.")?;
    if store.directory != Path::new(&directory) {
        return Err("The selected data directory changed.".into());
    }
    store.pending_sessions()
}
#[tauri::command]
async fn desktop_open_note(
    name: String,
    directory: String,
    state: State<'_, Desktop>,
) -> Result<(), String> {
    if name.contains(['/', '\\']) || !name.ends_with(".md") {
        return Err("Invalid note filename.".into());
    }
    let current = state.store.lock().map_err(|error| error.to_string())?;
    if current
        .as_ref()
        .is_none_or(|store| store.directory != Path::new(&directory))
    {
        return Err("The selected directory changed.".into());
    }
    let path = current
        .as_ref()
        .ok_or("Choose a directory first.")?
        .directory
        .join("notes")
        .join(name);
    if !path.is_file() || path.is_symlink() {
        return Err("Markdown file is missing.".into());
    }
    let mut child = std::process::Command::new("xdg-open")
        .arg(path)
        .spawn()
        .map_err(|error| error.to_string())?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}
#[tauri::command]
async fn desktop_open_resource(resource: String, state: State<'_, Desktop>) -> Result<(), String> {
    let directory = state
        .store
        .lock()
        .map_err(|error| error.to_string())?
        .as_ref()
        .ok_or("Choose a directory first.")?
        .directory
        .clone();
    let home = std::env::var_os("HOME").map(PathBuf::from);
    let target = resource::resolve(&resource, &directory, home.as_deref())?;
    let mut child = std::process::Command::new("xdg-open")
        .arg(target)
        .spawn()
        .map_err(|error| error.to_string())?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}
#[tauri::command]
async fn desktop_enable_backups(state: State<'_, Desktop>) -> Result<(), String> {
    let settings = backups::Settings::load(&state.config.with_file_name("backup-settings.json"))?;
    configure_backups(&settings)
}

#[tauri::command]
async fn desktop_backup_settings(state: State<'_, Desktop>) -> Result<backups::Settings, String> {
    backups::Settings::load(&state.config.with_file_name("backup-settings.json"))
}

#[tauri::command]
async fn desktop_set_backup_settings(
    settings: backups::Settings,
    state: State<'_, Desktop>,
) -> Result<Option<String>, String> {
    let mut current = state.store.lock().map_err(|error| error.to_string())?;
    settings.save(&state.config.with_file_name("backup-settings.json"))?;
    if let Some(store) = current.as_mut() {
        store.backup_settings = settings.clone();
    }
    // Saving preferences still works if the host has no user systemd session.
    Ok(configure_backups(&settings).err())
}

#[tauri::command]
async fn desktop_backup_now(directory: String, state: State<'_, Desktop>) -> Result<(), String> {
    let current = state.store.lock().map_err(|error| error.to_string())?;
    let store = current.as_ref().ok_or("Choose a data directory first.")?;
    if store.directory != Path::new(&directory) {
        return Err("The selected directory changed.".into());
    }
    store.backup_now(chrono::Local::now().date_naive())
}

fn configure_backups(settings: &backups::Settings) -> Result<(), String> {
    #[cfg(feature = "benchmark")]
    if benchmark::directory().is_some() {
        return Ok(());
    }
    let home = std::env::var_os("HOME").ok_or("HOME is unavailable")?;
    let config = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(home).join(".config"));
    let units = config.join("systemd/user");
    std::fs::create_dir_all(&units).map_err(|error| error.to_string())?;
    if !settings.enabled {
        if units.join("hyperforest-backup.timer").exists() {
            let output = std::process::Command::new("systemctl")
                .args(["--user", "disable", "--now", "hyperforest-backup.timer"])
                .output()
                .map_err(|error| error.to_string())?;
            if !output.status.success() {
                return Err(String::from_utf8_lossy(&output.stderr).into_owned());
            }
        }
        return Ok(());
    }
    let executable = std::env::var_os("APPIMAGE")
        .map(PathBuf::from)
        .unwrap_or(std::env::current_exe().map_err(|error| error.to_string())?);
    let escaped = executable
        .to_string_lossy()
        .replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('%', "%%");
    let service = format!("[Unit]\nDescription=Scheduled hyperforest recovery snapshots\n[Service]\nType=oneshot\nExecStart=\"{escaped}\" --backup-only\n");
    let timer = "[Unit]\nDescription=Scheduled hyperforest recovery snapshots\n[Timer]\nOnCalendar=daily\nPersistent=true\n[Install]\nWantedBy=timers.target\n";
    store::atomic_write(
        &units.join("hyperforest-backup.service"),
        service.as_bytes(),
    )?;
    store::atomic_write(&units.join("hyperforest-backup.timer"), timer.as_bytes())?;
    for args in [
        vec!["--user", "daemon-reload"],
        vec!["--user", "enable", "--now", "hyperforest-backup.timer"],
    ] {
        let output = std::process::Command::new("systemctl")
            .args(args)
            .output()
            .map_err(|error| error.to_string())?;
        if !output.status.success() {
            return Err(String::from_utf8_lossy(&output.stderr).into_owned());
        }
    }
    Ok(())
}
fn backup_only() -> Result<(), String> {
    let config = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            PathBuf::from(std::env::var_os("HOME").unwrap_or_default()).join(".config")
        });
    let directory = config.join("io.github.ogmutlu.hyperforest");
    let settings = backups::Settings::load(&directory.join("backup-settings.json"))?;
    if !settings.enabled {
        return Ok(());
    }
    let selected = directory.join("data-directory");
    if !selected.exists() {
        return Ok(());
    }
    let path = PathBuf::from(std::fs::read_to_string(selected).map_err(|error| error.to_string())?);
    let mut store = match Store::open(path) {
        Ok(store) => store,
        Err(message) if message.contains("already open") => return Ok(()),
        Err(message) => return Err(message),
    };
    store.backup_settings = settings;
    if store.directory.join("workspace.yaml").exists() {
        store.backup_if_due(chrono::Local::now().date_naive())?;
    }
    Ok(())
}
pub fn run() {
    if std::env::args().any(|arg| arg == "--backup-only") {
        if let Err(error) = backup_only() {
            eprintln!("{error}");
            std::process::exit(1);
        }
        return;
    }
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let directory = app.path().app_config_dir()?;
            std::fs::create_dir_all(&directory)?;
            #[cfg(feature = "benchmark")]
            benchmark::prepare(&directory)?;
            app.manage(Desktop {
                store: Mutex::new(None),
                config: directory.join("data-directory"),
            });
            tray::install(app)?;
            #[cfg(target_os = "linux")]
            crate::panel::install(app);
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                let tauri::WindowEvent::CloseRequested { api, .. } = event else {
                    return;
                };
                api.prevent_close();
                let _ = window.hide();
            }
        });
    #[cfg(feature = "benchmark")]
    let builder = builder
        .on_page_load(|webview, payload| {
            if webview.label() == "main"
                && benchmark::directory().is_some()
                && payload.event() == tauri::webview::PageLoadEvent::Finished
            {
                if let Err(error) = webview.eval(include_str!("benchmark.js")) {
                    eprintln!("{error}");
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            archive::desktop_export_archive,
            archive::desktop_import_archive,
            tray::desktop_tray_state,
            desktop_show_window,
            desktop_open_widget,
            desktop_widget_action,
            desktop_quit,
            desktop_notify,
            desktop_load,
            desktop_select,
            desktop_save,
            desktop_pending_sessions,
            desktop_open_note,
            desktop_open_resource,
            desktop_enable_backups,
            desktop_backup_settings,
            desktop_set_backup_settings,
            desktop_backup_now,
            benchmark::desktop_benchmark_result
        ]);
    #[cfg(not(feature = "benchmark"))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        archive::desktop_export_archive,
        archive::desktop_import_archive,
        tray::desktop_tray_state,
        desktop_show_window,
        desktop_open_widget,
        desktop_widget_action,
        desktop_quit,
        desktop_notify,
        desktop_load,
        desktop_select,
        desktop_save,
        desktop_pending_sessions,
        desktop_open_note,
        desktop_open_resource,
        desktop_enable_backups,
        desktop_backup_settings,
        desktop_set_backup_settings,
        desktop_backup_now
    ]);
    builder
        .run(tauri::generate_context!())
        .expect("Could not start hyperforest");
}
