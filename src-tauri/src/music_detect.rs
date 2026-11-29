//! Accurate, zero-permission macOS MediaRemote NowPlaying & music state detector.
//!
//! Distinguishes cleanly between three states:
//! - `"playing"` (`active = true, paused = false`): A media/music app is actively playing audio
//!   (`MRMediaRemoteGetNowPlayingApplicationIsPlaying == true` and `PlaybackRate > 0.01`).
//! - `"paused"` (`active = false, paused = true`): A music player (e.g. 汽水音乐, Apple Music,
//!   Spotify, 网易云音乐, QQ音乐) is open or has a paused track loaded (`PlaybackRate == 0`),
//!   WITHOUT false-triggering ENE's music groove even if background apps (like UURemote or WebKit)
//!   keep CoreAudio's output device open!
//! - `"idle"` (`active = false, paused = false`): No active or paused music player session.

use crate::config::AppSettings;
use serde::Serialize;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

static MUSIC_ACTIVE: AtomicBool = AtomicBool::new(false);
static MUSIC_SNAPSHOT: OnceLock<Mutex<MusicActivePayload>> = OnceLock::new();
static SELF_AUDIO_EPOCH: OnceLock<Instant> = OnceLock::new();
static SELF_AUDIO_UNTIL_MS: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MusicActivePayload {
    pub active: bool,
    pub paused: bool,
    pub state: String,
    pub player: Option<String>,
    pub title: Option<String>,
}

impl Default for MusicActivePayload {
    fn default() -> Self {
        Self {
            active: false,
            paused: false,
            state: "idle".to_string(),
            player: None,
            title: None,
        }
    }
}

#[inline]
fn mono_ms() -> u64 {
    let base = SELF_AUDIO_EPOCH.get_or_init(Instant::now);
    base.elapsed().as_millis() as u64
}

/// Called when KuroCat itself plays purr/yowl/typing audio so its own sound effects
/// never false-trigger fallback audio detection.
pub fn notify_self_audio_active(duration_ms: u64) {
    let until = mono_ms().saturating_add(duration_ms.min(5_000));
    SELF_AUDIO_UNTIL_MS.store(until, Ordering::Relaxed);
}

#[inline]
#[allow(dead_code)]
fn is_self_audio_recent() -> bool {
    let until = SELF_AUDIO_UNTIL_MS.load(Ordering::Relaxed);
    until > 0 && mono_ms() < until
}

pub fn is_music_active() -> bool {
    MUSIC_ACTIVE.load(Ordering::Relaxed)
}

pub fn current_music_player() -> Option<String> {
    current_music_snapshot().player
}

pub fn current_music_snapshot() -> MusicActivePayload {
    MUSIC_SNAPSHOT
        .get_or_init(|| Mutex::new(MusicActivePayload::default()))
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default()
}

/// Pure classifier logic unit-tested across playing, paused, and background-silent cases.
pub(crate) fn classify_music_state(
    mr_available: bool,
    mr_is_playing: bool,
    mr_playback_rate: Option<f64>,
    mr_client_bundle: Option<&str>,
    mr_client_name: Option<&str>,
    mr_title: Option<&str>,
    running_music_app: Option<&str>,
) -> MusicActivePayload {
    // Ignore KuroCat's own bundle if WebKit ever registers a transient audio session
    if let Some(bundle) = mr_client_bundle {
        if bundle.eq_ignore_ascii_case("com.kurocat.pet") {
            return match running_music_app {
                Some(app_name) => MusicActivePayload {
                    active: false,
                    paused: true,
                    state: "paused".to_string(),
                    player: Some(app_name.to_string()),
                    title: None,
                },
                None => MusicActivePayload::default(),
            };
        }
    }

    let resolved_player = mr_client_name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
        .or_else(|| {
            mr_client_bundle
                .and_then(friendly_player_name_from_bundle)
                .map(ToOwned::to_owned)
        })
        .or_else(|| running_music_app.map(ToOwned::to_owned));

    let clean_title = mr_title
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);

    if mr_available {
        let rate_ok = mr_playback_rate.map(|r| r > 0.01).unwrap_or(mr_is_playing);
        let actively_playing = mr_is_playing && rate_ok;
        if actively_playing {
            return MusicActivePayload {
                active: true,
                paused: false,
                state: "playing".to_string(),
                player: resolved_player,
                title: clean_title,
            };
        }

        // Not playing! Check if a music player app is open or has a paused NowPlaying session.
        let has_paused_session =
            running_music_app.is_some() || clean_title.is_some() || resolved_player.is_some();
        if has_paused_session {
            return MusicActivePayload {
                active: false,
                paused: true,
                state: "paused".to_string(),
                player: resolved_player,
                title: clean_title,
            };
        }

        return MusicActivePayload::default();
    }

    // Fallback when MediaRemote is unavailable
    if let Some(app_name) = running_music_app {
        return MusicActivePayload {
            active: false,
            paused: true,
            state: "paused".to_string(),
            player: Some(app_name.to_string()),
            title: None,
        };
    }
    MusicActivePayload::default()
}

// A paused song can keep a HAL output stream alive briefly. Prefer an
// explicit pause from Soda itself; use HAL when the media session is missing.
fn with_soda_output(base: MusicActivePayload, bundle: Option<&str>, rate: Option<f64>,
                    sustained_output: bool) -> MusicActivePayload {
    let soda_session = bundle.is_some_and(|id| friendly_player_name_from_bundle(id) == Some("汽水音乐"));
    if base.active || !sustained_output || (soda_session && rate.is_some_and(|r| r == 0.0)) {
        return base;
    }
    MusicActivePayload {
        active: true, paused: false, state: "playing".into(),
        player: Some("汽水音乐".into()), title: if soda_session { base.title } else { None },
    }
}

#[cfg(target_os = "macos")]
extern "C" {
    fn kuro_soda_output_active() -> bool;
}

fn friendly_player_name_from_bundle(bundle_id: &str) -> Option<&'static str> {
    let b = bundle_id.trim().to_ascii_lowercase();
    if b.contains("com.soda.music") || b.contains("qishui") {
        Some("汽水音乐")
    } else if b == "com.apple.music" || b == "com.apple.itunes" {
        Some("Apple Music")
    } else if b.contains("com.spotify.client") {
        Some("Spotify")
    } else if b.contains("com.netease.163music") {
        Some("网易云音乐")
    } else if b.contains("com.tencent.qqmusicmac") {
        Some("QQ音乐")
    } else if b.contains("com.kugou") {
        Some("酷狗音乐")
    } else if b.contains("com.kuwo") {
        Some("酷我音乐")
    } else if b.contains("lx-music") {
        Some("洛雪音乐")
    } else if b.contains("yesplaymusic") {
        Some("YesPlayMusic")
    } else if b.contains("cider") {
        Some("Cider")
    } else {
        None
    }
}

#[cfg(target_os = "macos")]
mod mac_media {
    use block2::{Block, RcBlock};
    use objc2::msg_send;
    use objc2::rc::autoreleasepool;
    use objc2::runtime::{AnyClass, AnyObject};
    use objc2_foundation::{NSArray, NSString};
    use std::ffi::{c_char, c_void, CStr};
    use std::sync::{mpsc, OnceLock};
    use std::time::Duration;

    const RTLD_LAZY: i32 = 0x1;

    extern "C" {
        fn dlopen(filename: *const c_char, flags: i32) -> *mut c_void;
        fn dlsym(handle: *mut c_void, symbol: *const c_char) -> *mut c_void;
        fn dispatch_get_global_queue(identifier: isize, flags: usize) -> *mut c_void;
    }

    type MrGetIsPlayingFn = unsafe extern "C" fn(*mut c_void, &Block<dyn Fn(u8)>);
    type MrGetClientFn = unsafe extern "C" fn(*mut c_void, &Block<dyn Fn(*const c_void)>);
    type MrGetInfoFn = unsafe extern "C" fn(*mut c_void, &Block<dyn Fn(*const AnyObject)>);
    type MrClientStrFn = unsafe extern "C" fn(*const c_void) -> *const NSString;

    struct MediaRemoteSyms {
        get_is_playing: MrGetIsPlayingFn,
        get_client: Option<MrGetClientFn>,
        get_info: Option<MrGetInfoFn>,
        client_bundle: Option<MrClientStrFn>,
        client_name: Option<MrClientStrFn>,
    }

    // Function pointers resolved from system framework live for the lifetime of the process.
    unsafe impl Send for MediaRemoteSyms {}
    unsafe impl Sync for MediaRemoteSyms {}

    fn media_remote() -> Option<&'static MediaRemoteSyms> {
        static SYMS: OnceLock<Option<MediaRemoteSyms>> = OnceLock::new();
        SYMS.get_or_init(|| unsafe {
            let path = c"/System/Library/PrivateFrameworks/MediaRemote.framework/MediaRemote";
            let handle = dlopen(path.as_ptr(), RTLD_LAZY);
            if handle.is_null() {
                return None;
            }
            let sym_play = dlsym(
                handle,
                c"MRMediaRemoteGetNowPlayingApplicationIsPlaying".as_ptr(),
            );
            if sym_play.is_null() {
                return None;
            }
            let sym_client = dlsym(handle, c"MRMediaRemoteGetNowPlayingClient".as_ptr());
            let sym_info = dlsym(handle, c"MRMediaRemoteGetNowPlayingInfo".as_ptr());
            let sym_bundle = dlsym(handle, c"MRNowPlayingClientGetBundleIdentifier".as_ptr());
            let sym_name = dlsym(handle, c"MRNowPlayingClientGetDisplayName".as_ptr());

            Some(MediaRemoteSyms {
                get_is_playing: std::mem::transmute::<*mut c_void, MrGetIsPlayingFn>(sym_play),
                get_client: (!sym_client.is_null())
                    .then(|| std::mem::transmute::<*mut c_void, MrGetClientFn>(sym_client)),
                get_info: (!sym_info.is_null())
                    .then(|| std::mem::transmute::<*mut c_void, MrGetInfoFn>(sym_info)),
                client_bundle: (!sym_bundle.is_null())
                    .then(|| std::mem::transmute::<*mut c_void, MrClientStrFn>(sym_bundle)),
                client_name: (!sym_name.is_null())
                    .then(|| std::mem::transmute::<*mut c_void, MrClientStrFn>(sym_name)),
            })
        })
        .as_ref()
    }

    pub struct RawNowPlaying {
        pub mr_available: bool,
        pub is_playing: bool,
        pub playback_rate: Option<f64>,
        pub client_bundle: Option<String>,
        pub client_name: Option<String>,
        pub title: Option<String>,
    }

    unsafe fn nsstring_ptr_to_rust(ptr: *const NSString) -> Option<String> {
        if ptr.is_null() {
            return None;
        }
        let utf8: *const c_char = msg_send![ptr, UTF8String];
        if utf8.is_null() {
            return None;
        }
        let s = CStr::from_ptr(utf8).to_string_lossy().trim().to_string();
        (!s.is_empty()).then_some(s)
    }

    pub fn query_now_playing() -> RawNowPlaying {
        let Some(mr) = media_remote() else {
            return RawNowPlaying {
                mr_available: false,
                is_playing: false,
                playback_rate: None,
                client_bundle: None,
                client_name: None,
                title: None,
            };
        };

        unsafe {
            let queue = dispatch_get_global_queue(0, 0);
            if queue.is_null() {
                return RawNowPlaying {
                    mr_available: false,
                    is_playing: false,
                    playback_rate: None,
                    client_bundle: None,
                    client_name: None,
                    title: None,
                };
            }

            // 1. IsPlaying
            let (tx_play, rx_play) = mpsc::sync_channel::<bool>(1);
            let block_play = RcBlock::new(move |playing: u8| {
                let _ = tx_play.try_send(playing != 0);
            });
            (mr.get_is_playing)(queue, &block_play);
            let Ok(is_playing) = rx_play.recv_timeout(Duration::from_millis(350)) else {
                return RawNowPlaying {
                    mr_available: false,
                    is_playing: false,
                    playback_rate: None,
                    client_bundle: None,
                    client_name: None,
                    title: None,
                };
            };

            // 2. Client bundle & display name
            let mut client_bundle = None;
            let mut client_name = None;
            if let Some(get_client) = mr.get_client {
                let b_fn = mr.client_bundle;
                let n_fn = mr.client_name;
                let (tx_cli, rx_cli) = mpsc::sync_channel::<(Option<String>, Option<String>)>(1);
                let block_cli = RcBlock::new(move |client: *const c_void| {
                    if client.is_null() {
                        let _ = tx_cli.try_send((None, None));
                        return;
                    }
                    let bundle = b_fn.and_then(|f| nsstring_ptr_to_rust(f(client)));
                    let name = n_fn.and_then(|f| nsstring_ptr_to_rust(f(client)));
                    let _ = tx_cli.try_send((bundle, name));
                });
                get_client(queue, &block_cli);
                if let Ok((b, n)) = rx_cli.recv_timeout(Duration::from_millis(300)) {
                    client_bundle = b;
                    client_name = n;
                }
            }

            // 3. PlaybackRate & Title
            let mut playback_rate = None;
            let mut title = None;
            if let Some(get_info) = mr.get_info {
                let (tx_info, rx_info) = mpsc::sync_channel::<(Option<f64>, Option<String>)>(1);
                let block_info = RcBlock::new(move |dict: *const AnyObject| {
                    if dict.is_null() {
                        let _ = tx_info.try_send((None, None));
                        return;
                    }
                    let out = autoreleasepool(|_| {
                        let k_rate =
                            NSString::from_str("kMRMediaRemoteNowPlayingInfoPlaybackRate");
                        let v_rate: *const AnyObject = msg_send![dict, objectForKey: &*k_rate];
                        let rate = if !v_rate.is_null() {
                            let r: f64 = msg_send![v_rate, doubleValue];
                            Some(r)
                        } else {
                            None
                        };

                        let k_title = NSString::from_str("kMRMediaRemoteNowPlayingInfoTitle");
                        let v_title: *const NSString = msg_send![dict, objectForKey: &*k_title];
                        let t = nsstring_ptr_to_rust(v_title);
                        (rate, t)
                    });
                    let _ = tx_info.try_send(out);
                });
                get_info(queue, &block_info);
                if let Ok((r, t)) = rx_info.recv_timeout(Duration::from_millis(300)) {
                    playback_rate = r;
                    title = t;
                }
            }

            RawNowPlaying {
                mr_available: true,
                is_playing,
                playback_rate,
                client_bundle,
                client_name,
                title,
            }
        }
    }

    /// Detects if a dedicated standalone music player application is currently open in NSWorkspace.
    pub fn detect_running_music_player() -> Option<String> {
        autoreleasepool(|_| unsafe {
            let cls = AnyClass::get(c"NSWorkspace")?;
            let ws: *const AnyObject = msg_send![cls, sharedWorkspace];
            if ws.is_null() {
                return None;
            }
            let apps: *const NSArray<AnyObject> = msg_send![ws, runningApplications];
            if apps.is_null() {
                return None;
            }
            let count: usize = msg_send![apps, count];
            for i in 0..count {
                let app: *const AnyObject = msg_send![apps, objectAtIndex: i];
                if app.is_null() {
                    continue;
                }
                let bid_ns: *const NSString = msg_send![app, bundleIdentifier];
                if let Some(bid) = nsstring_ptr_to_rust(bid_ns) {
                    if let Some(friendly) = super::friendly_player_name_from_bundle(&bid) {
                        return Some(friendly.to_string());
                    }
                }
                let name_ns: *const NSString = msg_send![app, localizedName];
                if let Some(name) = nsstring_ptr_to_rust(name_ns) {
                    if name.contains("汽水音乐")
                        || name.contains("网易云音乐")
                        || name.contains("QQ音乐")
                        || name.contains("酷狗")
                        || name.contains("洛雪")
                        || name.eq_ignore_ascii_case("Spotify")
                        || name.eq_ignore_ascii_case("Music")
                    {
                        return Some(name);
                    }
                }
            }
            None
        })
    }
}

#[cfg(windows)]
fn windows_playback(
    manager: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager,
) -> Option<MusicActivePayload> {
    use windows::Media::Control::GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status;
    let session = manager.GetCurrentSession().ok()?;
    let status = session.GetPlaybackInfo().ok()?.PlaybackStatus().ok()?;
    let active = status == Status::Playing;
    if !active && status != Status::Paused { return None; }
    Some(MusicActivePayload {
        active, paused: !active, state: if active { "playing" } else { "paused" }.into(),
        player: session.SourceAppUserModelId().ok().map(|s| s.to_string()),
        title: None,
    })
}

pub fn start_music_watcher(
    app: AppHandle,
    _settings: Arc<Mutex<AppSettings>>,
    paused_guard: Arc<AtomicBool>,
) {
    std::thread::spawn(move || {
        let mut last_payload = MusicActivePayload::default();
        #[cfg(target_os = "macos")]
        let mut cached_running_app: Option<(Instant, Option<String>)> = None;

        #[cfg(target_os = "macos")]
        let mut previous_soda_output = false;

        #[cfg(windows)]
        let winrt = unsafe {
            use windows::Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED};
            RoInitialize(RO_INIT_MULTITHREADED).is_ok()
        };
        #[cfg(windows)]
        let mut manager = None;
        #[cfg(windows)]
        let mut next_request = Instant::now();

        loop {
            std::thread::sleep(Duration::from_millis(850));

            if paused_guard.load(Ordering::Relaxed) {
                #[cfg(target_os = "macos")]
                { previous_soda_output = false; }
                if last_payload != MusicActivePayload::default() {
                    last_payload = MusicActivePayload::default();
                    MUSIC_ACTIVE.store(false, Ordering::Relaxed);
                    if let Ok(mut g) = MUSIC_SNAPSHOT
                        .get_or_init(|| Mutex::new(MusicActivePayload::default()))
                        .lock()
                    {
                        *g = last_payload.clone();
                    }
                    let _ = app.emit("kuro-music-active", last_payload.clone());
                }
                continue;
            }

            #[cfg(target_os = "macos")]
            let next = {
                let now = Instant::now();
                let running_app = match cached_running_app {
                    Some((ts, ref cached)) if now.duration_since(ts) < Duration::from_secs(3) => {
                        cached.clone()
                    }
                    _ => {
                        let fresh = mac_media::detect_running_music_player();
                        cached_running_app = Some((now, fresh.clone()));
                        fresh
                    }
                };
                let np = mac_media::query_now_playing();
                let base = classify_music_state(
                    np.mr_available,
                    np.is_playing,
                    np.playback_rate,
                    np.client_bundle.as_deref(),
                    np.client_name.as_deref(),
                    np.title.as_deref(),
                    running_app.as_deref(),
                );
                let output = !base.active && unsafe { kuro_soda_output_active() };
                let sustained = output && previous_soda_output;
                previous_soda_output = output;
                with_soda_output(base, np.client_bundle.as_deref(), np.playback_rate, sustained)
            };

            #[cfg(windows)]
            let next = {
                if winrt && manager.is_none() && Instant::now() >= next_request {
                    use windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager as Sessions;
                    next_request = Instant::now() + Duration::from_secs(30);
                    manager = Sessions::RequestAsync().and_then(|request| request.get()).ok();
                }
                manager.as_ref().and_then(windows_playback).unwrap_or_default()
            };
            #[cfg(not(any(windows, target_os = "macos")))]
            let next = MusicActivePayload::default();

            if next != last_payload {
                MUSIC_ACTIVE.store(next.active, Ordering::Relaxed);
                if let Ok(mut g) = MUSIC_SNAPSHOT
                    .get_or_init(|| Mutex::new(MusicActivePayload::default()))
                    .lock()
                {
                    *g = next.clone();
                }
                last_payload = next.clone();
                let _ = app.emit("kuro-music-active", next);
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::classify_music_state;

    #[test]
    fn soda_fallback_requires_output_and_respects_identified_pauses() {
        let paused = classify_music_state(true, false, None, None, None, None, Some("汽水音乐"));
        assert!(!super::with_soda_output(paused.clone(), None, None, false).active);
        assert!(super::with_soda_output(paused.clone(), None, None, true).active);
        assert!(!super::with_soda_output(paused.clone(), Some("com.soda.music"), Some(0.0), true).active);
        let other = classify_music_state(true, false, Some(0.0), Some("com.apple.Music"), None, Some("other"), None);
        let fallback = super::with_soda_output(other, Some("com.apple.Music"), Some(0.0), true);
        assert_eq!(fallback.player.as_deref(), Some("汽水音乐"));
        assert!(fallback.title.is_none());
    }

    #[test]
    fn distinguishes_music_app_open_paused_from_actual_playback() {
        // 1. User opened 汽水音乐 with a song paused (IsPlaying=false, PlaybackRate=0.0):
        // MUST report state="paused", active=false (NEVER falsely enter music groove!)
        let paused = classify_music_state(
            true,
            false,
            Some(0.0),
            Some("com.soda.music"),
            Some("汽水音乐"),
            Some("我会牵着你手同进退(烟嗓版)"),
            Some("汽水音乐"),
        );
        assert!(!paused.active);
        assert!(paused.paused);
        assert_eq!(paused.state, "paused");
        assert_eq!(paused.player.as_deref(), Some("汽水音乐"));
        assert_eq!(
            paused.title.as_deref(),
            Some("我会牵着你手同进退(烟嗓版)")
        );

        // 2. User clicks Play in 汽水音乐 (IsPlaying=true, PlaybackRate=1.0):
        // Immediately enters state="playing", active=true!
        let playing = classify_music_state(
            true,
            true,
            Some(1.0),
            Some("com.soda.music"),
            Some("汽水音乐"),
            Some("我会牵着你手同进退(烟嗓版)"),
            Some("汽水音乐"),
        );
        assert!(playing.active);
        assert!(!playing.paused);
        assert_eq!(playing.state, "playing");

        // 3. Music app merely launched with empty queue (IsPlaying=false, no NowPlaying info):
        // Reports state="paused", active=false!
        let just_opened =
            classify_music_state(true, false, None, None, None, None, Some("Apple Music"));
        assert!(!just_opened.active);
        assert!(just_opened.paused);
        assert_eq!(just_opened.state, "paused");

        // 4. No music app open (even if UURemote holds CoreAudio speaker open!):
        // Reports state="idle", active=false, paused=false!
        let idle = classify_music_state(true, false, None, None, None, None, None);
        assert!(!idle.active);
        assert!(!idle.paused);
        assert_eq!(idle.state, "idle");
    }
}
