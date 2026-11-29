import { KuroCatEngine } from '../src/catEngine';

type Scenario = { title: string; setup: (e: KuroCatEngine) => void; tick?: (e: KuroCatEngine, t: number) => void };

const L = [0x41, 0x53, 0x44, 0x46, 0x57, 0x45, 0x52]; // A S D F W E R
const R = [0x4a, 0x4b, 0x4c, 0x55, 0x49, 0x4f, 0x50]; // J K L U I O P

const params = new URLSearchParams(location.search);
const only = params.get('only');

const scenarios: Scenario[] = [
  { title: '1 待机 Idle', setup: () => {} },
  {
    title: '2 正常打字 Typing',
    setup: () => {},
    tick: (e, t) => {
      const step = Math.floor(t / 180);
      const left = step % 2 === 0;
      const vk = (left ? L : R)[step % 7];
      if (t % 180 < 17) { e.onKeyDown(vk, false); setTimeout(() => e.onKeyUp(vk), 90); }
    },
  },
  {
    title: '3 高速打字 Overdrive',
    setup: () => {},
    tick: (e, t) => {
      const step = Math.floor(t / 70);
      const vk = (step % 2 === 0 ? L : R)[step % 7];
      if (t % 70 < 17) { e.onKeyDown(vk, false); setTimeout(() => e.onKeyUp(vk), 40); }
    },
  },
  {
    title: '4 鼠标移动+点击 Mouse',
    setup: () => {},
    tick: (e, t) => {
      e.onGlobalMouseMove(0.5 + 0.2 * Math.sin(t / 300), 0.5 + 0.15 * Math.cos(t / 260));
      if (Math.floor(t / 600) % 2 === 0 && t % 600 < 17) { e.onMouseDown('left'); setTimeout(() => e.onMouseUp('left'), 160); }
    },
  },
  {
    title: '5 左手鼠标+右手打字 Mixed',
    setup: () => {},
    tick: (e, t) => {
      e.onGlobalMouseMove(0.5 + 0.2 * Math.sin(t / 300), 0.5);
      const step = Math.floor(t / 200);
      const vk = R[step % 7];
      if (t % 200 < 17) { e.onKeyDown(vk, false); setTimeout(() => e.onKeyUp(vk), 90); }
    },
  },
  {
    title: '6 摸头 Pet',
    setup: () => {},
    tick: (e, t) => { if (t % 400 < 17) e.applyRemotePet('head'); },
  },
  { title: '7 隐私捂眼 Privacy', setup: (e) => e.setPrivacyMode(true) },
  { title: '8 拎起 Lifted', setup: (e) => e.triggerScruffDemo(60000) },
  { title: '9 音乐 Music', setup: (e) => e.setMusicListening(true, 'Music', false, 'Kagerou Daze') },
];

const grid = document.getElementById('grid')!;
const engines: { e: KuroCatEngine; s: Scenario }[] = [];
scenarios.forEach((s, i) => {
  if (only && String(i + 1) !== only) return;
  const cell = document.createElement('div');
  cell.className = 'cell';
  const label = document.createElement('span');
  label.textContent = s.title;
  const c = document.createElement('canvas');
  cell.append(label, c);
  grid.append(cell);
  const e = new KuroCatEngine(c, { embedded: true });
  e.setCatAppearance('ene');
  e.setRenderScale(1.0);
  e.start();
  try { s.setup(e); } catch (err) { label.textContent += ' ERR ' + String(err); }
  engines.push({ e, s });
});

const t0 = performance.now();
const freezeAt = Number(params.get('ms') || 2600);
const iv = setInterval(() => {
  const t = performance.now() - t0;
  for (const { e, s } of engines) { try { s.tick?.(e, t); } catch { /* ignore */ } }
  if (t > freezeAt) {
    document.title = 'READY';
  }
}, 16);
