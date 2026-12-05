mod atomic_file;

#[cfg(target_os = "android")]
mod android;

#[cfg(desktop)]
mod archive;
#[cfg(desktop)]
mod backups;
#[cfg(all(desktop, feature = "benchmark"))]
mod benchmark;
#[cfg(desktop)]
mod desktop;
#[cfg(desktop)]
mod hiper;
#[cfg(target_os = "linux")]
mod panel;
#[cfg(desktop)]
mod resource;
#[cfg(desktop)]
mod store;
#[cfg(desktop)]
mod tray;

#[cfg(desktop)]
pub fn run() {
    desktop::run();
}

#[cfg(target_os = "android")]
#[tauri::mobile_entry_point]
pub fn run() {
    android::run();
}
