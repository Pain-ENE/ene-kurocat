export type MacModifierId = 'cmd' | 'opt' | 'ctrl' | 'shift' | 'fn';

export interface ModifierMeta {
  id: MacModifierId;
  symbol: string;
  macName: string;
  shortLabel: string;
  pcHintLeft: string;
  pcHintRight: string;
  accentClass: string;
}

export const MODIFIER_META: Record<MacModifierId, ModifierMeta> = {
  cmd: {
    id: 'cmd',
    symbol: '⌘',
    macName: 'Command',
    shortLabel: '⌘ Command',
    pcHintLeft: '左⌘ · 机械键盘 Win/Alt',
    pcHintRight: '右⌘ · 右Alt/Win',
    accentClass: 'mod-cmd',
  },
  opt: {
    id: 'opt',
    symbol: '⌥',
    macName: 'Option',
    shortLabel: '⌥ Option',
    pcHintLeft: '左⌥ · 机械键盘 Alt/Win',
    pcHintRight: '右⌥ · 右Alt',
    accentClass: 'mod-opt',
  },
  ctrl: {
    id: 'ctrl',
    symbol: '⌃',
    macName: 'Control',
    shortLabel: '⌃ Control',
    pcHintLeft: '左⌃ · Ctrl',
    pcHintRight: '右⌃ · 右Ctrl',
    accentClass: 'mod-ctrl',
  },
  shift: {
    id: 'shift',
    symbol: '⇧',
    macName: 'Shift',
    shortLabel: '⇧ Shift',
    pcHintLeft: '左⇧ · Shift',
    pcHintRight: '右⇧ · 右Shift',
    accentClass: 'mod-shift',
  },
  fn: {
    id: 'fn',
    symbol: '🌐',
    macName: 'Fn',
    shortLabel: 'fn 地球键',
    pcHintLeft: 'Fn · 功能/地球键',
    pcHintRight: 'Fn',
    accentClass: 'mod-fn',
  },
};

export interface ShortcutItem {
  /** Display keycap tokens, e.g. ['⌘', 'C'] or ['⌘', '⇧', '4'] */
  keys: string[];
  /** Optional trigger VK code for live flash highlight when user completes the chord */
  triggerVk?: number;
  /** Concise Chinese title following Apple macOS localization terminology */
  title: string;
  /** Optional Windows-switcher migration note (e.g. "原 Win+L", "剪切粘贴") */
  winNote?: string;
  /** Category: 'app' (frontmost app specific) | 'system' (macOS essential) */
  scope?: 'app' | 'system';
}

export type AppProfileId = 'finder' | 'browser' | 'code' | 'terminal' | 'editor' | 'chat' | 'general';

export interface ResolvedAppContext {
  profile: AppProfileId;
  displayName: string;
}

export function classifyFrontmostApp(bundleId: string, appName: string): ResolvedAppContext {
  const bid = (bundleId || '').toLowerCase();
  const name = (appName || '').trim();
  const lowerName = name.toLowerCase();

  if (bid === 'com.apple.finder' || lowerName === 'finder' || name === '访达') {
    return { profile: 'finder', displayName: '访达 Finder' };
  }
  if (
    bid.includes('chrome') ||
    bid.includes('safari') ||
    bid.includes('firefox') ||
    bid.includes('edgemac') ||
    bid.includes('arc') ||
    bid.includes('brave')
  ) {
    return { profile: 'browser', displayName: name || '浏览器' };
  }
  if (
    bid.includes('terminal') ||
    bid.includes('iterm') ||
    bid.includes('warp') ||
    bid.includes('kitty') ||
    bid.includes('alacritty') ||
    bid.includes('ghostty')
  ) {
    return { profile: 'terminal', displayName: name || '终端 Terminal' };
  }
  if (
    bid.includes('vscode') ||
    bid.includes('antigravity') ||
    bid.includes('cursor') ||
    bid.includes('jetbrains') ||
    bid.includes('xcode') ||
    bid.includes('zed') ||
    lowerName.includes('antigravity') ||
    lowerName.includes('code') ||
    lowerName.includes('cursor')
  ) {
    return { profile: 'code', displayName: name || '开发工具' };
  }
  if (
    bid.includes('typora') ||
    bid.includes('pages') ||
    bid.includes('word') ||
    bid.includes('wpsoffice') ||
    bid.includes('notes') ||
    bid.includes('notion') ||
    bid.includes('obsidian')
  ) {
    return { profile: 'editor', displayName: name || '文档与笔记' };
  }
  if (
    bid.includes('tencent.qq') ||
    bid.includes('xinwechat') ||
    bid.includes('wechat') ||
    bid.includes('discord') ||
    bid.includes('telegram') ||
    bid.includes('feishu') ||
    bid.includes('dingtalk')
  ) {
    return { profile: 'chat', displayName: name || '即时通讯' };
  }
  return { profile: 'general', displayName: name || 'macOS 系统' };
}

/** Canonical chord signature in Apple HIG order: ⌃ ⌥ ⇧ ⌘ fn */
export function buildModifierSignature(mods: {
  ctrl: boolean;
  opt: boolean;
  shift: boolean;
  cmd: boolean;
  fn: boolean;
}): string {
  const parts: string[] = [];
  if (mods.ctrl) parts.push('ctrl');
  if (mods.opt) parts.push('opt');
  if (mods.shift) parts.push('shift');
  if (mods.cmd) parts.push('cmd');
  if (mods.fn) parts.push('fn');
  return parts.join('+');
}

const APP_CMD_SHORTCUTS: Record<AppProfileId, ShortcutItem[]> = {
  finder: [
    { keys: ['⌘', '⌫'], triggerVk: 0x08, title: '移到废纸篓', winNote: '原 Delete 删文件', scope: 'app' },
    { keys: ['⌘', '↓'], triggerVk: 0x28, title: '打开文件/进入目录', winNote: 'Mac 回车是重命名!', scope: 'app' },
    { keys: ['⌘', '↑'], triggerVk: 0x26, title: '返回上一级目录', winNote: '原 Alt+↑', scope: 'app' },
    { keys: ['⌘', 'I'], triggerVk: 0x49, title: '显示简介 / 属性', winNote: '查看大小与路径', scope: 'app' },
  ],
  browser: [
    { keys: ['⌘', 'T'], triggerVk: 0x54, title: '新建标签页', scope: 'app' },
    { keys: ['⌘', 'W'], triggerVk: 0x57, title: '关闭当前标签页', winNote: '不退出浏览器', scope: 'app' },
    { keys: ['⌘', 'L'], triggerVk: 0x4c, title: '聚焦地址栏搜索', scope: 'app' },
    { keys: ['⌘', 'R'], triggerVk: 0x52, title: '刷新页面', winNote: '原 F5', scope: 'app' },
  ],
  code: [
    { keys: ['⌘', 'P'], triggerVk: 0x50, title: '快速打开文件', scope: 'app' },
    { keys: ['⌘', 'B'], triggerVk: 0x42, title: '切换侧边栏', scope: 'app' },
    { keys: ['⌘', '/'], triggerVk: 0xbf, title: '切换行注释', scope: 'app' },
    { keys: ['⌘', 'J'], triggerVk: 0x4a, title: '显示/隐藏终端面板', scope: 'app' },
  ],
  terminal: [
    { keys: ['⌘', 'K'], triggerVk: 0x4b, title: '清空终端滚屏', scope: 'app' },
    { keys: ['⌘', 'T'], triggerVk: 0x54, title: '新建终端标签', scope: 'app' },
    { keys: ['⌘', 'C'], triggerVk: 0x43, title: '拷贝选中文本', winNote: '中断命令按 ⌃C!', scope: 'app' },
    { keys: ['⌘', 'V'], triggerVk: 0x56, title: '粘贴命令文本', scope: 'app' },
  ],
  editor: [
    { keys: ['⌘', 'S'], triggerVk: 0x53, title: '保存文稿', scope: 'app' },
    { keys: ['⌘', 'F'], triggerVk: 0x46, title: '页内查找', scope: 'app' },
    { keys: ['⌘', 'B'], triggerVk: 0x42, title: '加粗选中文字', scope: 'app' },
    { keys: ['⌘', 'Z'], triggerVk: 0x5a, title: '撤销上一步', scope: 'app' },
  ],
  chat: [
    { keys: ['⌘', 'F'], triggerVk: 0x46, title: '搜索联系人/聊天记录', scope: 'app' },
    { keys: ['⌘', 'W'], triggerVk: 0x57, title: '隐藏聊天窗口', winNote: '后台继续收消息', scope: 'app' },
  ],
  general: [],
};

const SYSTEM_CMD_BASE: ShortcutItem[] = [
  { keys: ['⌘', 'Space'], triggerVk: 0x20, title: '聚焦搜索 Spotlight', winNote: '快速启动/算术', scope: 'system' },
  { keys: ['⌘', 'C'], triggerVk: 0x43, title: '拷贝 Copy', winNote: '原 Ctrl+C', scope: 'system' },
  { keys: ['⌘', 'V'], triggerVk: 0x56, title: '粘贴 Paste', winNote: '原 Ctrl+V', scope: 'system' },
  { keys: ['⌘', 'Tab'], triggerVk: 0x09, title: '切换应用 App', winNote: '原 Alt+Tab', scope: 'system' },
  { keys: ['⌘', '`'], triggerVk: 0xc0, title: '同应用内切换窗口', winNote: '超实用!', scope: 'system' },
  { keys: ['⌘', 'W'], triggerVk: 0x57, title: '关闭当前窗口', winNote: '完全退出按 ⌘Q', scope: 'system' },
  { keys: ['⌘', ','], triggerVk: 0xbc, title: '打开当前应用设置', winNote: '全 Mac 通用', scope: 'system' },
  { keys: ['⌘', 'Z'], triggerVk: 0x5a, title: '撤销 Undo', winNote: '重做按 ⌘⇧Z', scope: 'system' },
];

export function resolveShortcutsForModifiers(
  sig: string,
  appCtx: ResolvedAppContext,
): { subtitle: string; items: ShortcutItem[] } {
  switch (sig) {
    case 'cmd': {
      const appItems = APP_CMD_SHORTCUTS[appCtx.profile] ?? [];
      const seenTriggers = new Set(appItems.map((i) => i.triggerVk));
      const merged = [
        ...appItems,
        ...SYSTEM_CMD_BASE.filter((s) => !seenTriggers.has(s.triggerVk)),
      ].slice(0, 8);
      return {
        subtitle: '⌘ Command 核心快捷键（替代 Windows 的 Ctrl）',
        items: merged,
      };
    }

    case 'shift+cmd': {
      const extra: ShortcutItem[] =
        appCtx.profile === 'finder'
          ? [
              { keys: ['⌘', '⇧', 'G'], triggerVk: 0x47, title: '前往路径文件夹…', winNote: '输入 / 直达目录', scope: 'app' },
              { keys: ['⌘', '⇧', '.'], triggerVk: 0xbe, title: '显示/隐藏隐藏文件', winNote: '查看 .git 等', scope: 'app' },
            ]
          : appCtx.profile === 'browser'
            ? [
                { keys: ['⌘', '⇧', 'T'], triggerVk: 0x54, title: '恢复刚关闭的标签页', scope: 'app' },
                { keys: ['⌘', '⇧', 'N'], triggerVk: 0x4e, title: '打开无痕/隐私窗口', scope: 'app' },
              ]
            : appCtx.profile === 'code'
              ? [
                  { keys: ['⌘', '⇧', 'P'], triggerVk: 0x50, title: '打开命令面板', scope: 'app' },
                  { keys: ['⌘', '⇧', 'F'], triggerVk: 0x46, title: '全局跨文件搜索', scope: 'app' },
                ]
              : [];
      const sysItems: ShortcutItem[] = [
        { keys: ['⌘', '⇧', '4'], triggerVk: 0x34, title: '框选区域截图', winNote: '按空格可截单窗口', scope: 'system' },
        { keys: ['⌘', '⇧', '5'], triggerVk: 0x35, title: '截图与屏幕录制面板', winNote: '原 Win+Shift+S', scope: 'system' },
        { keys: ['⌘', '⇧', '3'], triggerVk: 0x33, title: '截取整个屏幕', scope: 'system' },
        { keys: ['⌘', '⇧', 'Z'], triggerVk: 0x5a, title: '重做 Redo', winNote: '原 Ctrl+Y', scope: 'system' },
        { keys: ['⌘', '⇧', 'N'], triggerVk: 0x4e, title: '新建文件夹 (访达)', scope: 'system' },
      ];
      return {
        subtitle: '⌘⇧ 截图录屏与进阶操作',
        items: [...extra, ...sysItems].slice(0, 8),
      };
    }

    case 'opt':
      return {
        subtitle: '⌥ Option 光标跳词与扩展功能（对应 Alt）',
        items: [
          { keys: ['⌥', '⌫'], triggerVk: 0x08, title: '向前删除整个单词', winNote: '原 Ctrl+Backspace' },
          { keys: ['⌥', '←'], triggerVk: 0x25, title: '光标向左跳过一词', winNote: '原 Ctrl+←' },
          { keys: ['⌥', '→'], triggerVk: 0x27, title: '光标向右跳过一词', winNote: '原 Ctrl+→' },
          { keys: ['⌥', '⌘', 'V'], triggerVk: 0x56, title: '移动文件到此处', winNote: 'Mac 版剪切粘贴!' },
          { keys: ['⌥', '⌘', 'Esc'], triggerVk: 0x1b, title: '强制退出卡死应用', winNote: '原 任务管理器' },
          { keys: ['⌥', '点击绿灯'], title: '最大化窗口而非全屏', winNote: '保留顶部菜单栏' },
        ],
      };

    case 'opt+cmd':
      return {
        subtitle: '⌘⌥ 文件剪切移动与系统管理',
        items: [
          { keys: ['⌘', '⌥', 'V'], triggerVk: 0x56, title: '将已拷贝文件移动到此', winNote: '替代 Win Ctrl+X!' },
          { keys: ['⌘', '⌥', 'Esc'], triggerVk: 0x1b, title: '强制退出应用程序', winNote: '原 Ctrl+Shift+Esc' },
          { keys: ['⌘', '⌥', 'C'], triggerVk: 0x43, title: '拷贝文件完整路径', winNote: '访达超实用', scope: 'app' },
          { keys: ['⌘', '⌥', 'I'], triggerVk: 0x49, title: '开发者工具 DevTools', winNote: '浏览器原 F12', scope: 'app' },
          { keys: ['⌘', '⌥', 'H'], triggerVk: 0x48, title: '隐藏其他所有窗口', winNote: '专注当前窗口' },
          { keys: ['⌘', '⌥', 'D'], triggerVk: 0x44, title: '自动隐藏/显示程序坞 Dock' },
        ],
      };

    case 'ctrl':
      return {
        subtitle: '⌃ Control 桌面空间、输入法与终端中断',
        items: [
          { keys: ['⌃', 'Space'], triggerVk: 0x20, title: '切换中/英文输入法', winNote: '系统标准切换' },
          { keys: ['⌃', '↑'], triggerVk: 0x26, title: '调度中心 Mission Control', winNote: '鸟瞰所有窗口' },
          { keys: ['⌃', '←'], triggerVk: 0x25, title: '切换到左侧桌面空间' },
          { keys: ['⌃', '→'], triggerVk: 0x27, title: '切换到右侧桌面空间' },
          { keys: ['⌃', 'A'], triggerVk: 0x41, title: '光标移至行首', winNote: 'Mac 全局相当于 Home' },
          { keys: ['⌃', 'E'], triggerVk: 0x45, title: '光标移至行尾', winNote: 'Mac 全局相当于 End' },
          { keys: ['⌃', 'C'], triggerVk: 0x43, title: '终端中断当前进程', winNote: '拷贝请按 ⌘C!' },
        ],
      };

    case 'ctrl+cmd':
      return {
        subtitle: '⌃⌘ 锁屏、全屏与表情符号',
        items: [
          { keys: ['⌃', '⌘', 'Q'], triggerVk: 0x51, title: '立即锁定屏幕', winNote: '原 Win + L' },
          { keys: ['⌃', '⌘', 'Space'], triggerVk: 0x20, title: '打开 Emoji 表情与符号', winNote: '原 Win + .' },
          { keys: ['⌃', '⌘', 'F'], triggerVk: 0x46, title: '进入 / 退出沉浸全屏' },
          { keys: ['⌃', '⌘', '⇧', '4'], triggerVk: 0x34, title: '区域截图直接进剪贴板', winNote: '免存文件直接粘贴' },
        ],
      };

    case 'ctrl+shift+cmd':
      return {
        subtitle: '⌃⇧⌘ 截图直存剪贴板（可直接 ⌘V 粘贴）',
        items: [
          { keys: ['⌃', '⇧', '⌘', '4'], triggerVk: 0x34, title: '框选截图到剪贴板', winNote: '直接 ⌘V 发微信/QQ!' },
          { keys: ['⌃', '⇧', '⌘', '3'], triggerVk: 0x33, title: '全屏截图到剪贴板' },
        ],
      };

    case 'fn':
      return {
        subtitle: '🌐 Fn 键（紧凑机械键盘导航与向后删除）',
        items: [
          { keys: ['fn', '⌫'], triggerVk: 0x08, title: '向后删除字符 Forward Del', winNote: '原 Delete 键' },
          { keys: ['fn', '←'], triggerVk: 0x25, title: '滚动到顶部 Home' },
          { keys: ['fn', '→'], triggerVk: 0x27, title: '滚动到底部 End' },
          { keys: ['fn', '↑'], triggerVk: 0x26, title: '向上翻页 Page Up' },
          { keys: ['fn', '↓'], triggerVk: 0x28, title: '向下翻页 Page Down' },
          { keys: ['fn', 'E'], triggerVk: 0x45, title: '打开表情与符号面板' },
        ],
      };

    case 'shift':
      return {
        subtitle: '⇧ Shift 连续选择与大写输入',
        items: [
          { keys: ['⇧', '⌘', '4'], title: '加按 ⌘ + 4 区域截图', winNote: '最常用截图' },
          { keys: ['⇧', '⌘', '5'], title: '加按 ⌘ + 5 录屏/截图面板' },
          { keys: ['⇧', '⌘', 'Z'], title: '加按 ⌘ + Z 重做上一步' },
          { keys: ['⇧', '← / →'], title: '逐字扩展选中文本' },
        ],
      };

    default:
      return {
        subtitle: '当前组合键快捷提示',
        items: [
          { keys: ['⌘', 'Space'], triggerVk: 0x20, title: '聚焦搜索 Spotlight' },
          { keys: ['⌘', '⇧', '4'], triggerVk: 0x34, title: '区域截图' },
          { keys: ['⌃', '⌘', 'Q'], triggerVk: 0x51, title: '锁定屏幕', winNote: '原 Win+L' },
          { keys: ['⌘', '⌥', 'V'], triggerVk: 0x56, title: '剪切移动文件', winNote: '访达内使用' },
        ],
      };
  }
}

export function describeSingleKeyVk(vk: number): string | null {
  if (vk >= 0x41 && vk <= 0x5a) return String.fromCharCode(vk);
  if (vk >= 0x30 && vk <= 0x39) return String.fromCharCode(vk);
  if (vk >= 0x70 && vk <= 0x7b) return `F${vk - 0x70 + 1}`;
  switch (vk) {
    case 0x20:
      return 'Space 空格';
    case 0x0d:
    case 0x10d:
      return '↩ Return';
    case 0x08:
      return '⌫ Delete';
    case 0x2e:
      return '⌦ Fwd Del';
    case 0x09:
      return '⇥ Tab';
    case 0x1b:
      return '⎋ Esc';
    case 0x14:
      return '⇪ Caps';
    case 0x25:
      return '←';
    case 0x26:
      return '↑';
    case 0x27:
      return '→';
    case 0x28:
      return '↓';
    case 0xbd:
      return '-';
    case 0xbb:
      return '=';
    case 0xdb:
      return '[';
    case 0xdd:
      return ']';
    case 0xdc:
      return '\\';
    case 0xba:
      return ';';
    case 0xde:
      return "'";
    case 0xbc:
      return ',';
    case 0xbe:
      return '.';
    case 0xbf:
      return '/';
    case 0xc0:
      return '`';
    default:
      return null;
  }
}
