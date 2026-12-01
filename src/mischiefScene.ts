import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { poses, type MischiefPose } from './mischief';

const bundled = import.meta.glob<string>('./assets/ene/mischief/*.png', { eager: true, query: '?url', import: 'default' });
const query = new URLSearchParams(location.search);
const action = query.get('action') as MischiefPose;
const breed = query.get('breed') ?? '';
const native = '__TAURI_INTERNALS__' in window;
const stage = document.querySelector('main')!;
const art = document.querySelector('img')!;
let objectUrl: string | undefined;
let closed = false;
function finish() {
  if (closed) return;
  closed = true;
  stage.hidden = true;
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  if (native) void getCurrentWindow().close().catch(console.warn);
}

async function run() {
  if (!poses.includes(action)) return finish();
  stage.className = action + (query.get('side') === 'right' ? ' right' : '');
  for (const key of ['x', 'y']) {
    const value = Number(query.get(key) ?? 50);
    stage.style.setProperty('--pet-' + key, (Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 50) + '%');
  }
  let src = breed === 'ene' ? bundled['./assets/ene/mischief/' + action + '.png'] : undefined;
  if (native) {
    const bytes = new Uint8Array(await invoke<ArrayBuffer>('mischief_image', { breed, action }));
    if (bytes.length) {
      objectUrl = URL.createObjectURL(new Blob([bytes], { type: bytes[0] === 0x89 ? 'image/png' : 'image/webp' }));
      src = objectUrl;
    }
  }
  if (!src) return finish();
  await new Promise<void>((resolve, reject) => {
    art.onload = () => resolve();
    art.onerror = () => reject(new Error('Unreadable pose image'));
    art.src = src;
  });
  if (native) await invoke('mischief_ready', { breed });
  stage.classList.add('playing');
  art.addEventListener('animationend', finish, { once: true });
  window.setTimeout(finish, matchMedia('(prefers-reduced-motion: reduce)').matches ? 1750 : 5300);
}
void run().catch(err => { console.warn('Mischief artwork', err); finish(); });
