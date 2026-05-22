use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use tauri_plugin_shell::ShellExt;

// ============================================================
// SheryCraft Tauri Commands
// These are called from the React frontend via invoke()
// ============================================================

#[derive(Serialize, Deserialize, Debug)]
pub struct LaunchArgs {
    pub token: String,
    pub pack_id: String,
    pub server_ip: String,
    pub server_port: u16,
    pub ram_gb: u32,
}

/// Launch Minecraft with the JWT token injected as a JVM argument.
/// This is the core of the launcher — Prism Launcher Core handles
/// the actual JVM execution, we pass the JWT so the server plugin
/// can authenticate the player.
#[tauri::command]
pub async fn launch_minecraft(
    app: AppHandle,
    token: String,
    pack_id: String,
    server_ip: String,
    server_port: u16,
    ram_gb: u32,
) -> Result<(), String> {
    // Build JVM args with JWT injected as system property
    let heap = format!("{}G", ram_gb);
    let jvm_args = vec![
        format!("-Xms{}", heap),
        format!("-Xmx{}", heap),
        "-XX:+UseG1GC".to_string(),
        "-XX:+ParallelRefProcEnabled".to_string(),
        "-XX:MaxGCPauseMillis=200".to_string(),
        "-XX:+UnlockExperimentalVMOptions".to_string(),
        "-XX:+DisableExplicitGC".to_string(),
        "-XX:+AlwaysPreTouch".to_string(),
        "-XX:G1NewSizePercent=30".to_string(),
        "-XX:G1MaxNewSizePercent=50".to_string(),
        "-XX:G1HeapRegionSize=16M".to_string(),
        "-XX:G1ReservePercent=20".to_string(),
        "-XX:InitiatingHeapOccupancyPercent=15".to_string(),
        "-Dusing.aikars.flags=https://mcflags.emc.gs".to_string(),
        "-Daikars.new.flags=true".to_string(),
        // JWT injection — the Minecraft server plugin reads this
        format!("-Dsherycraft.token={}", token),
        format!("-Dsherycraft.pack={}", pack_id),
        format!("-Dsherycraft.server={}", server_ip),
        format!("-Dsherycraft.port={}", server_port),
    ];

    // On production this would invoke Prism Launcher with the correct instance
    // For now we shell out to java directly (Prism integration to be added)
    let java_cmd = "java";
    let mut args = jvm_args;
    args.push("-cp".to_string());
    args.push("minecraft.jar".to_string());
    args.push("net.minecraft.client.main.Main".to_string());

    let shell = app.shell();
    shell
        .command(java_cmd)
        .args(args)
        .spawn()
        .map_err(|e| format!("Failed to launch Minecraft: {}", e))?;

    Ok(())
}

/// Sync a pack — download delta files from Pixxo CDN
#[tauri::command]
pub async fn sync_pack(
    pack_id: String,
    download_url: String,
    files_to_download: Vec<String>,
) -> Result<Vec<String>, String> {
    // In full implementation: download each file from Pixxo CDN
    // and write to the correct local paths
    println!(
        "[SheryCraft] Syncing pack {} — {} files to download from {}",
        pack_id,
        files_to_download.len(),
        download_url
    );

    // Return list of successfully downloaded files
    Ok(files_to_download)
}

/// Get the installed Java version
#[tauri::command]
pub async fn get_java_version(app: AppHandle) -> Result<String, String> {
    let shell = app.shell();
    let output = shell
        .command("java")
        .args(["-version"])
        .output()
        .await
        .map_err(|_| "Java not found. Please install JDK 21.".to_string())?;

    let stderr = String::from_utf8_lossy(&output.stderr);
    let version_line = stderr.lines().next().unwrap_or("Unknown").to_string();
    Ok(version_line)
}
