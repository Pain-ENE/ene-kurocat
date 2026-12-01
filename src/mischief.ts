import { invoke } from '@tauri-apps/api/core';

export const poses = ['press', 'cling', 'peek', 'stretch'] as const;
export type MischiefPose = typeof poses[number];
export interface MischiefPack { folder: string; actions: MischiefPose[] }
export const getPack = (breed: string) => invoke<MischiefPack>('mischief_pack', { breed });
export type PlayResult = 'playing' | 'missing' | 'busy' | 'unsupported';
export function play(breed: string, action: MischiefPose, automatic = false) {
  return invoke<PlayResult>('mischief_play', { breed, action, right: Math.random() < .5, automatic });
}

type Options = { catBreed: string; mischiefMode?: boolean };
export function mischiefController(get: () => Options, busy: () => boolean) {
  let timer: number | undefined;
  let skin: string | undefined;
  let previous: MischiefPose | undefined;
  let lastInput = performance.now();
  let generation = 0;
  let visible = false;
  function schedule(first: boolean) {
    const id = generation;
    // The first visit is sooner. Later visits never accumulate while the user is busy.
    const wait = first ? 45000 + Math.random() * 45000 : (3 + Math.random() * 4) * 60000;
    timer = window.setTimeout(async () => {
      if (id !== generation) return;
      try {
        if (!skin || busy() || performance.now() - lastInput < 15000) return;
        const { actions } = await getPack(skin);
        if (id !== generation || !skin || busy() || performance.now() - lastInput < 15000) return;
        const pool = actions.length > 1 ? actions.filter(a => a !== previous) : actions;
        if (!pool.length) return;
        const action = pool[Math.floor(Math.random() * pool.length)];
        if (await play(skin, action, true) === 'playing') previous = action;
      } catch (err) { console.warn('Mischief visit', err); }
      finally { if (id === generation) schedule(false); }
    }, wait);
  }
  function sync() {
    const s = get();
    const enabledSkin = s.mischiefMode ? s.catBreed : undefined;
    if (skin === enabledSkin) return;
    skin = enabledSkin;
    ++generation;
    window.clearTimeout(timer);
    previous = undefined;
    if (skin) schedule(true);
  }
  function visibility(shown: boolean) {
    visible = shown;
    document.body.classList.toggle('mischief-away', shown);
  }
  function stop() {
    if (visible) void invoke('mischief_stop').catch(console.warn);
  }
  return { sync, visibility, stop, input: () => { lastInput = performance.now(); } };
}
