import './hud.css';
import { isWindowsPlatform } from './i18n';
import { windowsKeys, windowsSuggestions } from './windowsShortcuts';
const windows = isWindowsPlatform();
let english = false;
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  MODIFIER_META,
  buildModifierSignature,
  classifyFrontmostApp,
  describeSingleKeyVk,
  resolveShortcutsForModifiers,
  type MacModifierId,
  type ResolvedAppContext,
  type ShortcutItem,
} from './macosShortcuts';

interface HudSettingsSlice {
  language?: string;
  keyHudEnabled?: boolean;
  shortcutHintsEnabled?: boolean;
}

type InputEvent =
  | { kind: 'keyDown'; vk: number; scan: number; repeat: boolean }
  | { kind: 'keyUp'; vk: number; scan: number }
  | { kind: 'privacyTyping' }
  | { kind: string };

interface FrontAppPayload {
  bundleId: string;
  name: string;
}

const LONG_PRESS_MS = 420;
const RING_START_MS = 90;
const CHORD_LINGER_MS = 320;
const RING_CIRCUMFERENCE = 2 * Math.PI * 7.5; // 47.12

const stageEl = document.getElementById('hud-stage') as HTMLDivElement;
const surfaceEl = document.getElementById('hud-surface') as HTMLDivElement;
const keycapsEl = document.getElementById('hud-keycaps') as HTMLDivElement;
const actionBadgeEl = document.getElementById('hud-action-badge') as HTMLDivElement;
const holdRingWrapEl = document.getElementById('hud-hold-ring-wrap') as HTMLDivElement;
const holdProgressEl = document.getElementById('hud-hold-progress') as unknown as SVGCircleElement;
const sheetEl = document.getElementById('hud-sheet') as HTMLDivElement;
const appPillEl = document.getElementById('hud-app-pill') as HTMLSpanElement;
const subtitleEl = document.getElementById('hud-combo-subtitle') as HTMLSpanElement;
const pcTipEl = document.getElementById('hud-pc-map-tip') as HTMLSpanElement;
const gridEl = document.getElementById('hud-shortcut-grid') as HTMLDivElement;

let hudEnabled = true;
let shortcutHintsEnabled = true;
let privacyActive = false;
let frontApp: ResolvedAppContext = { profile: 'general', displayName: 'macOS 系统' };

// Track exact left/right modifier VKs held
const heldVks = new Set<number>();
let activeNonModVk: number | null = null;
let modHoldStartedAt: number | null = null;
let nonModPressedDuringHold = false;
let sheetExpanded = false;
let lastRenderedSig = '';
let currentItems: ShortcutItem[] = [];
let lingerUntil = 0;
let triggeredVkFlash: number | null = null;
let rafId: number | null = null;

function isModifierVk(vk: number): boolean {
  return (
    vk === 0x5b ||
    vk === 0x5c || // Command L/R
    vk === 0xa4 ||
    vk === 0xa5 ||
    vk === 0x12 || // Option L/R
    vk === 0xa2 ||
    vk === 0xa3 ||
    vk === 0x11 || // Control L/R
    vk === 0xa0 ||
    vk === 0xa1 ||
    vk === 0x10 || // Shift L/R
    vk === 0x13f // Mac Fn
  );
}

function getHeldModifierState() {
  const lCmd = heldVks.has(0x5b);
  const rCmd = heldVks.has(0x5c);
  const lOpt = heldVks.has(0xa4) || heldVks.has(0x12);
  const rOpt = heldVks.has(0xa5);
  const lCtrl = heldVks.has(0xa2) || heldVks.has(0x11);
  const rCtrl = heldVks.has(0xa3);
  const lShift = heldVks.has(0xa0) || heldVks.has(0x10);
  const rShift = heldVks.has(0xa1);
  const fn = heldVks.has(0x13f);
  return {
    cmd: lCmd || rCmd,
    opt: lOpt || rOpt,
    ctrl: lCtrl || rCtrl,
    shift: lShift || rShift,
    fn,
    sides: {
      cmd: rCmd && !lCmd ? 'right' : 'left',
      opt: rOpt && !lOpt ? 'right' : 'left',
      ctrl: rCtrl && !lCtrl ? 'right' : 'left',
      shift: rShift && !lShift ? 'right' : 'left',
      fn: 'left',
    } as Record<MacModifierId, 'left' | 'right'>,
  };
}

function renderKeycaps(mods: ReturnType<typeof getHeldModifierState>, extraKeyLabel: string | null): void {
  const order: MacModifierId[] = ['ctrl', 'opt', 'shift', 'cmd', 'fn'];
  const activeMods = order.filter((id) => mods[id]);

  const frag = document.createDocumentFragment();
  activeMods.forEach((id, idx) => {
    if (idx > 0) {
      const plus = document.createElement('span');
      plus.className = 'hud-plus';
      plus.textContent = '+';
      frag.appendChild(plus);
    }
    const meta = MODIFIER_META[id];
    const cap = document.createElement('div');
    cap.className = `apple-keycap ${meta.accentClass}`;

    const glyph = document.createElement('span');
    glyph.className = 'keycap-glyph';
    glyph.textContent = windows ? windowsKeys[id] : meta.symbol;

    const labels = document.createElement('div');
    labels.className = 'keycap-labels';

    const name = document.createElement('span');
    name.className = 'keycap-name';
    name.textContent = windows ? (mods.sides[id] === 'right' ? (english ? 'Right' : '右侧') : (english ? 'Left' : '左侧')) : meta.macName;

    const sub = document.createElement('span');
    sub.className = 'keycap-sub';
    sub.textContent = mods.sides[id] === 'right' ? meta.pcHintRight : meta.pcHintLeft;

    labels.appendChild(name);
    if (!windows) labels.appendChild(sub);
    cap.appendChild(glyph);
    cap.appendChild(labels);
    frag.appendChild(cap);
  });

  if (extraKeyLabel) {
    if (activeMods.length > 0) {
      const plus = document.createElement('span');
      plus.className = 'hud-plus';
      plus.textContent = '+';
      frag.appendChild(plus);
    }
    const keyCap = document.createElement('div');
    keyCap.className = 'apple-keycap mod-key';
    const glyph = document.createElement('span');
    glyph.className = 'keycap-glyph';
    glyph.textContent = extraKeyLabel;
    keyCap.appendChild(glyph);
    frag.appendChild(keyCap);
  }

  keycapsEl.replaceChildren(frag);
}

function renderShortcutSheet(sig: string): void {
  const { subtitle, items } = windows ? windowsSuggestions(sig, english) : resolveShortcutsForModifiers(sig, frontApp);
  currentItems = items;
  appPillEl.textContent = windows ? 'Windows' : frontApp.displayName;
  subtitleEl.textContent = subtitle;
  pcTipEl.textContent = windows ? '' : sig.includes('cmd')
    ? '提示：Mac 的 ⌘ 对应 Windows 的 Ctrl 快捷键'
    : sig.includes('opt')
      ? '提示：⌥ Option 常用作跳词与扩展菜单'
      : '长按修饰键智能速查';

  const frag = document.createDocumentFragment();
  for (const item of items) {
    const row = document.createElement('div');
    row.className = 'shortcut-row';
    if (triggeredVkFlash !== null && item.triggerVk === triggeredVkFlash) {
      row.classList.add('is-triggered');
    }

    const textWrap = document.createElement('div');
    textWrap.className = 'shortcut-text';

    const title = document.createElement('span');
    title.className = 'shortcut-title';
    title.textContent = item.title;
    textWrap.appendChild(title);

    if (item.winNote) {
      const note = document.createElement('span');
      note.className = 'shortcut-win-note';
      note.textContent = item.winNote;
      textWrap.appendChild(note);
    }

    const keysWrap = document.createElement('div');
    keysWrap.className = 'shortcut-keys';
    for (const k of item.keys) {
      const kbd = document.createElement('kbd');
      kbd.className = 'mini-kbd';
      kbd.textContent = k;
      keysWrap.appendChild(kbd);
    }

    row.appendChild(textWrap);
    row.appendChild(keysWrap);
    frag.appendChild(row);
  }
  gridEl.replaceChildren(frag);
}

function syncHudFrame(): void {
  rafId = null;
  const now = performance.now();

  if (!hudEnabled || privacyActive) {
    stageEl.classList.add('is-hidden');
    holdRingWrapEl.classList.add('hidden');
    sheetEl.classList.add('hidden');
    surfaceEl.classList.remove('is-expanded');
    return;
  }

  const mods = getHeldModifierState();
  const sig = buildModifierSignature(mods);
  const hasAnyMod = sig.length > 0;
  const extraLabel = activeNonModVk !== null ? describeSingleKeyVk(activeNonModVk) : null;

  if (!hasAnyMod && now >= lingerUntil) {
    stageEl.classList.add('is-hidden');
    sheetExpanded = false;
    lastRenderedSig = '';
    triggeredVkFlash = null;
    surfaceEl.classList.remove('is-expanded');
    sheetEl.classList.add('hidden');
    holdRingWrapEl.classList.add('hidden');
    actionBadgeEl.classList.add('hidden');
    return;
  }

  stageEl.classList.remove('is-hidden');

  if (hasAnyMod || extraLabel) {
    renderKeycaps(mods, extraLabel);
  }

  // Match live chord title (e.g. holding ⌘ and pressing C shows "拷贝 Copy" pill badge!)
  if (hasAnyMod && activeNonModVk !== null) {
    const { items } = resolveShortcutsForModifiers(sig, frontApp);
    const matched = items.find((it) => it.triggerVk === activeNonModVk);
    if (matched) {
      actionBadgeEl.textContent = matched.title;
      actionBadgeEl.classList.remove('hidden');
    } else {
      actionBadgeEl.classList.add('hidden');
    }
  } else if (now >= lingerUntil) {
    actionBadgeEl.classList.add('hidden');
  }

  // Long-press progress ring & automatic cheat-sheet expansion
  if (
    shortcutHintsEnabled &&
    hasAnyMod &&
    !nonModPressedDuringHold &&
    modHoldStartedAt !== null
  ) {
    const heldMs = now - modHoldStartedAt;
    if (heldMs >= LONG_PRESS_MS) {
      holdRingWrapEl.classList.add('hidden');
      if (!sheetExpanded || lastRenderedSig !== `${sig}|${frontApp.displayName}`) {
        sheetExpanded = true;
        lastRenderedSig = `${sig}|${frontApp.displayName}`;
        surfaceEl.classList.add('is-expanded');
        sheetEl.classList.remove('hidden');
        renderShortcutSheet(sig);
      }
    } else {
      if (!sheetExpanded) {
        if (heldMs >= RING_START_MS) {
          holdRingWrapEl.classList.remove('hidden');
          const p = Math.max(0, Math.min(1, (heldMs - RING_START_MS) / (LONG_PRESS_MS - RING_START_MS)));
          holdProgressEl.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - p)).toFixed(2);
        } else {
          holdRingWrapEl.classList.add('hidden');
        }
      } else if (lastRenderedSig !== `${sig}|${frontApp.displayName}`) {
        // Modifier chord changed while sheet is already open (e.g. ⌘ -> ⌘⇧): cross-update immediately!
        lastRenderedSig = `${sig}|${frontApp.displayName}`;
        renderShortcutSheet(sig);
      }
      scheduleTick();
    }
  } else {
    holdRingWrapEl.classList.add('hidden');
    if (sheetExpanded && triggeredVkFlash !== null && now < lingerUntil) {
      // Keep sheet briefly illuminated on the triggered row so user gets tactile confirmation
      renderShortcutSheet(sig || lastRenderedSig.split('|')[0]);
      scheduleTick();
    } else if (!hasAnyMod || nonModPressedDuringHold) {
      sheetExpanded = false;
      surfaceEl.classList.remove('is-expanded');
      sheetEl.classList.add('hidden');
    }
  }

  if (now < lingerUntil) {
    scheduleTick();
  }
}

function scheduleTick(): void {
  if (rafId === null) {
    rafId = requestAnimationFrame(syncHudFrame);
  }
}

async function refreshFrontmostApp(): Promise<void> {
  try {
    if (windows) return;
    const [bundleId, name] = await invoke<[string, string]>('get_frontmost_app_info');
    const info: FrontAppPayload = { bundleId, name };
    if (info) {
      frontApp = classifyFrontmostApp(info.bundleId, info.name);
      if (sheetExpanded) scheduleTick();
    }
  } catch {
    // ignore
  }
}

async function initHud(): Promise<void> {
  try {
    const s = await invoke<HudSettingsSlice>('get_settings');
    english = s.language === 'en-US';
    hudEnabled = s.keyHudEnabled !== false;
    shortcutHintsEnabled = s.shortcutHintsEnabled !== false;
  } catch {
    // defaults stay true
  }

  await listen<HudSettingsSlice>('kuro-settings', (ev) => {
    english = ev.payload.language === 'en-US';
    hudEnabled = ev.payload.keyHudEnabled !== false;
    shortcutHintsEnabled = ev.payload.shortcutHintsEnabled !== false;
    if (!hudEnabled) {
      heldVks.clear();
      activeNonModVk = null;
      modHoldStartedAt = null;
    }
    scheduleTick();
  });

  await listen<boolean>('kuro-privacy', (ev) => {
    privacyActive = Boolean(ev.payload);
    if (privacyActive) {
      heldVks.clear();
      activeNonModVk = null;
      modHoldStartedAt = null;
    }
    scheduleTick();
  });

  await listen<InputEvent>('kuro-input', (ev) => {
    if (!hudEnabled || privacyActive) return;
    const data = ev.payload;
    if (data.kind === 'keyDown' && 'vk' in data) {
      const vk = data.vk;
      if (isModifierVk(vk)) {
        const wasEmpty = getHeldModifierState();
        const hadAnyMod =
          wasEmpty.cmd || wasEmpty.opt || wasEmpty.ctrl || wasEmpty.shift || wasEmpty.fn;
        heldVks.add(vk);
        if (!hadAnyMod) {
          modHoldStartedAt = performance.now();
          nonModPressedDuringHold = false;
          activeNonModVk = null;
          triggeredVkFlash = null;
          void refreshFrontmostApp();
        }
        scheduleTick();
      } else if (!data.repeat) {
        const mods = getHeldModifierState();
        const hasAnyMod = mods.cmd || mods.opt || mods.ctrl || mods.shift || mods.fn;
        if (hasAnyMod) {
          activeNonModVk = vk;
          if (sheetExpanded && currentItems.some((i) => i.triggerVk === vk)) {
            triggeredVkFlash = vk;
            lingerUntil = performance.now() + CHORD_LINGER_MS;
          } else {
            nonModPressedDuringHold = true;
            lingerUntil = performance.now() + 260;
          }
          scheduleTick();
        }
      }
    } else if (data.kind === 'keyUp' && 'vk' in data) {
      const vk = data.vk;
      if (isModifierVk(vk)) {
        heldVks.delete(vk);
        const after = getHeldModifierState();
        const stillAnyMod =
          after.cmd || after.opt || after.ctrl || after.shift || after.fn;
        if (!stillAnyMod) {
          modHoldStartedAt = null;
          activeNonModVk = null;
        }
        scheduleTick();
      } else if (activeNonModVk === vk) {
        activeNonModVk = null;
        scheduleTick();
      }
    }
  });
}

void initHud();
