import zhCN from '../locales/zh-CN.json';
import enUS from '../locales/en-US.json';

export type ShippedLocale = 'zh-CN' | 'en-US';
export type LanguageSetting = ShippedLocale;
export const SHIPPED_LOCALES: readonly ShippedLocale[] = ['zh-CN', 'en-US'];

const RAW_CATALOGS = { 'zh-CN': zhCN, 'en-US': enUS };
const FLAT_CATALOGS: Record<ShippedLocale, Record<string, string>> = { 'zh-CN': {}, 'en-US': {} };

function flatten(prefix: string, obj: Record<string, unknown>, out: Record<string, string>): void {
  for (const [k, v] of Object.entries(obj)) {
    if (k === '_version') continue;
    const next = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      out[next] = v;
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      flatten(next, v as Record<string, unknown>, out);
    }
  }
}

for (const loc of SHIPPED_LOCALES) {
  flatten('', RAW_CATALOGS[loc], FLAT_CATALOGS[loc]);
}

export function normalizeLanguageSetting(raw?: string | null): LanguageSetting {
  return /^en(?:[-_]|$)/i.test((raw || '').trim()) ? 'en-US' : 'zh-CN';
}

let activeLocale: ShippedLocale = 'zh-CN';

export function isMacPlatform(): boolean {
  return typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || navigator.userAgent);
}

export function isWindowsPlatform(): boolean {
  return typeof navigator !== 'undefined' && /Win/i.test(navigator.platform || navigator.userAgent);
}

export function setActiveLocale(setting?: string | null, _backendResolved?: string | null): ShippedLocale {
  activeLocale = normalizeLanguageSetting(setting);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = activeLocale;
  }
  return activeLocale;
}

export function getActiveLocale(): ShippedLocale {
  return activeLocale;
}

export function t(key: string, vars?: Record<string, string | number>): string {
  const raw =
    FLAT_CATALOGS[activeLocale]?.[key] ??
    FLAT_CATALOGS['en-US']?.[key] ??
    key;
  if (!vars) return raw;
  let out = raw;
  for (const [k, v] of Object.entries(vars)) {
    out = out.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
  }
  return out;
}

export function localizeBreedName(id: string, fallbackName: string, builtin?: boolean): string {
  if (builtin !== false) {
    const key = `breeds.${id}`;
    const localized = FLAT_CATALOGS[activeLocale]?.[key];
    if (localized) return localized;
  }
  return fallbackName;
}

export function applyDomTranslations(root: Document | HTMLElement = document): void {
  const isMac = isMacPlatform();
  const resolveKey = (rawKey: string) =>
    rawKey === 'menu.toggle_lock'
      ? isMac
        ? 'menu.toggle_lock_macos'
        : 'menu.toggle_lock_windows'
      : rawKey;

  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const rawKey = el.dataset.i18n;
    if (!rawKey) return;
    el.textContent = t(resolveKey(rawKey));
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    const rawKey = el.dataset.i18nTitle;
    if (!rawKey) return;
    el.title = t(resolveKey(rawKey));
  });
}
