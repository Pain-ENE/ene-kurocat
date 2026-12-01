use crate::{config, AppState};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

static NEXT: AtomicU32 = AtomicU32::new(1);
static ACTIVE: AtomicU32 = AtomicU32::new(0);
static VISIBLE: AtomicU32 = AtomicU32::new(0);
const MAX_FILE: u64 = 8 * 1024 * 1024;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Pose { Press, Cling, Peek, Stretch }

impl Pose {
    const ALL: [Self; 4] = [Self::Press, Self::Cling, Self::Peek, Self::Stretch];
    fn name(self) -> &'static str {
        match self { Self::Press => "press", Self::Cling => "cling", Self::Peek => "peek", Self::Stretch => "stretch" }
    }
}

// Custom IDs can contain Unicode and separators. Encode bytes so each skin maps to one
// directory on both platforms, including case-insensitive volumes and Windows device names.
fn folder(root: &Path, breed: &str) -> PathBuf {
    let mut name = String::from("skin-");
    for b in breed.bytes() {
        if b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'_' {
            name.push(b as char);
        } else {
            use std::fmt::Write;
            let _ = write!(name, "%{b:02X}");
        }
    }
    root.join("mischief").join(name)
}

fn local_art(dir: &Path, pose: Pose) -> Option<PathBuf> {
    if !std::fs::symlink_metadata(dir).ok()?.is_dir() { return None; }
    for ext in ["webp", "png"] {
        let path = dir.join(format!("{}.{ext}", pose.name()));
        if let Ok(meta) = std::fs::symlink_metadata(&path) {
            if meta.is_file() && (12..=MAX_FILE).contains(&meta.len()) { return Some(path); }
        }
    }
    None
}

#[derive(Serialize)]
pub struct Pack {
    folder: PathBuf,
    actions: Vec<Pose>,
}

fn pack(breed: &str) -> Pack {
    let dir = folder(&config::app_data_dir(), breed);
    let actions = Pose::ALL.into_iter().filter(|&a| breed == "ene" || local_art(&dir, a).is_some()).collect();
    Pack { folder: dir, actions }
}

pub fn skin_supports(breed: &str, action: &str) -> bool {
    pack(breed).actions.iter().any(|pose| pose.name() == action)
}

#[tauri::command]
pub fn mischief_pack(breed: String) -> Pack { pack(&breed) }

#[tauri::command]
pub async fn mischief_image(breed: String, action: Pose) -> Result<tauri::ipc::Response, String> {
    let Some(path) = local_art(&folder(&config::app_data_dir(), &breed), action) else {
        return Ok(tauri::ipc::Response::new(Vec::new()));
    };
    use std::io::Read;
    let mut data = Vec::new();
    std::fs::File::open(path).map_err(|e| e.to_string())?.take(MAX_FILE + 1)
        .read_to_end(&mut data).map_err(|e| e.to_string())?;
    let png = data.starts_with(b"\x89PNG\r\n\x1a\n");
    let webp = data.starts_with(b"RIFF") && data.get(8..12) == Some(b"WEBP");
    if data.len() as u64 > MAX_FILE || !(png || webp) { return Err("Invalid PNG/WebP".into()); }
    Ok(tauri::ipc::Response::new(data))
}

pub fn visible() -> bool { VISIBLE.load(Ordering::Acquire) != 0 }

fn allowed(app: &AppHandle, breed: &str) -> bool {
    let state = app.state::<AppState>();
    if state.paused_guard.load(Ordering::Relaxed) || state.dragging.load(Ordering::Relaxed)
        || state.treat_active.load(Ordering::Relaxed) || crate::input_hook::password_field_active()
        || crate::game_detect::is_game_active() || !crate::is_pet_visible(app) { return false; }
    let s = state.settings.lock().unwrap();
    s.mischief_mode && s.cat_breed == breed
}

fn clear(app: &AppHandle, id: u32) {
    if VISIBLE.compare_exchange(id, 0, Ordering::AcqRel, Ordering::Acquire).is_ok() {
        let _ = app.emit_to("main", "mischief-visibility", false);
    }
    let _ = ACTIVE.compare_exchange(id, 0, Ordering::AcqRel, Ordering::Acquire);
}

fn close(app: &AppHandle, id: u32) {
    if let Some(w) = app.get_webview_window(&format!("mischief-{id}")) { let _ = w.destroy(); }
    clear(app, id);
}

#[tauri::command]
pub async fn mischief_stop(app: AppHandle) {
    let id = ACTIVE.load(Ordering::Acquire);
    if id != 0 { close(&app, id); }
}

#[tauri::command]
pub async fn mischief_ready(window: WebviewWindow, breed: String) -> Result<(), String> {
    let id = window.label().strip_prefix("mischief-").and_then(|n| n.parse::<u32>().ok()).ok_or("Wrong window")?;
    let app = window.app_handle();
    if ACTIVE.load(Ordering::Acquire) != id || !allowed(app, &breed) { close(app, id); return Err("Cancelled".into()); }
    let main = app.get_webview_window("main").ok_or("Pet closed")?;
    let monitor = main.current_monitor().map_err(|e| e.to_string())?.ok_or("No display")?;
    window.set_position(*monitor.position()).map_err(|e| e.to_string())?;
    window.set_size(*monitor.size()).map_err(|e| e.to_string())?;
    window.set_ignore_cursor_events(true).map_err(|e| e.to_string())?;
    window.show().map_err(|e| e.to_string())?;
    VISIBLE.store(id, Ordering::Release);
    let _ = app.emit_to("main", "mischief-visibility", true);
    Ok(())
}

#[tauri::command]
pub async fn mischief_play(app: AppHandle, breed: String, action: Pose, right: bool, automatic: bool) -> Result<&'static str, String> {
    if !allowed(&app, &breed) || (automatic && app.state::<AppState>().menu_open.load(Ordering::Relaxed)) { return Ok("busy"); }
    #[cfg(windows)]
    if crate::win_needs_win7_ulw() { return Ok("unsupported"); }
    if !pack(&breed).actions.contains(&action) { return Ok("missing"); }
    let main = app.get_webview_window("main").ok_or("Pet closed")?;
    let mon = main.current_monitor().map_err(|e| e.to_string())?.ok_or("No display")?;
    let pet = main.outer_position().map_err(|e| e.to_string())?;
    let size = main.outer_size().map_err(|e| e.to_string())?;
    let px = ((pet.x as f64 + size.width as f64 * 0.5 - mon.position().x as f64) / mon.size().width as f64 * 100.).clamp(0., 100.);
    let py = ((pet.y as f64 + size.height as f64 * 0.67 - mon.position().y as f64) / mon.size().height as f64 * 100.).clamp(0., 100.);
    let id = NEXT.fetch_add(1, Ordering::Relaxed);
    if ACTIVE.compare_exchange(0, id, Ordering::AcqRel, Ordering::Acquire).is_err() { return Ok("busy"); }
    let label = format!("mischief-{id}");
    let mut url = tauri::Url::parse("http://localhost/mischief.html").unwrap();
    url.query_pairs_mut().append_pair("breed", &breed).append_pair("action", action.name())
        .append_pair("side", if right { "right" } else { "left" })
        .append_pair("x", &format!("{px:.2}")).append_pair("y", &format!("{py:.2}"));
    let page = format!("mischief.html?{}", url.query().unwrap());
    let build = || -> tauri::Result<WebviewWindow> {
        let w = tauri::WebviewWindowBuilder::new(&app, &label, tauri::WebviewUrl::App(page.into()))
            .title("ENE").transparent(true).visible(false).focused(false).focusable(false)
            .decorations(false).shadow(false).resizable(false).always_on_top(true).skip_taskbar(true)
            .additional_browser_args(crate::WEBVIEW_BROWSER_ARGS).build()?;
        Ok(w)
    };
    let window = match build() { Ok(w) => w, Err(e) => { close(&app, id); return Err(e.to_string()); } };
    let handle = app.clone();
    window.on_window_event(move |event| {
        if matches!(event, tauri::WindowEvent::Destroyed) { clear(&handle, id); }
    });
    std::thread::spawn(move || {
        for _ in 0..40 {
            std::thread::sleep(std::time::Duration::from_millis(250));
            if ACTIVE.load(Ordering::Acquire) != id { return; }
            if !allowed(&app, &breed) { break; }
        }
        close(&app, id);
    });
    Ok("playing")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn skin_paths_stay_separate_and_below_pack_directory() {
        let root = Path::new("/pets");
        for name in ["../ene", "a/b", "A", "CON", "喵"] {
            assert_eq!(folder(root,name).parent(), Some(root.join("mischief").as_path()));
        }
        assert_ne!(folder(root,"A"), folder(root,"a"));
        assert_eq!(folder(root,"ene"), root.join("mischief/skin-ene"));
    }
}
