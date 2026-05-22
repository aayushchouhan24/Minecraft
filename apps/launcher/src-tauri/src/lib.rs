mod commands;

use tauri_plugin_shell::ShellExt;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            commands::launch_minecraft,
            commands::sync_pack,
            commands::get_java_version,
        ])
        .run(tauri::generate_context!())
        .expect("error while running SheryCraft launcher");
}
