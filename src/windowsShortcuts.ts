import type { MacModifierId, ShortcutItem } from './macosShortcuts';

export const windowsKeys: Record<MacModifierId, string> = {
  cmd: 'Win', opt: 'Alt', ctrl: 'Ctrl', shift: 'Shift', fn: 'Fn',
};

type Entry = [key: string, vk: number, zh: string, en: string];
const shortcuts: Record<string, Entry[]> = {
  ctrl: [['C', 67, '复制', 'Copy'], ['V', 86, '粘贴', 'Paste'], ['Z', 90, '撤销', 'Undo']],
  opt: [['Tab', 9, '切换窗口', 'Switch windows'], ['F4', 115, '关闭当前窗口', 'Close window']],
  cmd: [['E', 69, '打开文件资源管理器', 'File Explorer'], ['D', 68, '显示桌面', 'Show desktop'],
        ['I', 73, '打开设置', 'Settings'], ['L', 76, '锁定电脑', 'Lock PC']],
  shift: [['←', 37, '向左选择', 'Select left'], ['→', 39, '向右选择', 'Select right']],
  'ctrl+shift': [['Esc', 27, '任务管理器', 'Task Manager']],
  'shift+cmd': [['S', 83, '截取屏幕区域', 'Screen snip']],
};
export function windowsSuggestions(sig: string, english: boolean) {
  const mods = sig.split('+').map(id => windowsKeys[id as MacModifierId]);
  const items: ShortcutItem[] = (shortcuts[sig] ?? []).map(([key, vk, zh, en]) =>
    ({ keys: [...mods, key], triggerVk: vk, title: english ? en : zh }));
  return { subtitle: mods.join(' + '), items };
}
