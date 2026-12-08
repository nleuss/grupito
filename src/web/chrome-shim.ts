// Web-app build of the reader: a small stand-in for the extension APIs the reader uses.
// Storage lives in localStorage; the "service worker" requests (translate, lookup, analyze)
// run directly in the page. Must be imported before anything else.
import type { BgMessage } from '../shared/messages';
import { loadSecrets, loadSettings } from '../shared/settings';
import { errorMessage } from '../shared/util';
import { translate } from '../background/translate';
import { lookup } from '../background/dictionary';
import { baseLang } from '../shared/languages';
import { analyzeLocal } from '../text/tokenize';

type Changes = Record<string, { oldValue?: unknown; newValue?: unknown }>;
type Listener = (changes: Changes, area: string) => void;
const listeners = new Set<Listener>();
const PREFIX = 'vidioma:';

const read = (area: string, k: string): unknown => {
  const raw = localStorage.getItem(`${PREFIX}${area}:${k}`);
  return raw == null ? undefined : JSON.parse(raw);
};
const keysOf = (area: string) => {
  const p = `${PREFIX}${area}:`;
  return Object.keys(localStorage)
    .filter((k) => k.startsWith(p))
    .map((k) => k.slice(p.length));
};
const emit = (changes: Changes, area: string) => {
  if (Object.keys(changes).length) for (const l of listeners) l(changes, area);
};

function storageArea(area: 'local' | 'sync') {
  return {
    async get(keys?: string | string[] | Record<string, unknown> | null) {
      const list = keys == null ? keysOf(area) : typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
      const out: Record<string, unknown> = {};
      for (const k of list) {
        const v = read(area, k);
        if (v !== undefined) out[k] = v;
        else if (keys && typeof keys === 'object' && !Array.isArray(keys)) out[k] = (keys as Record<string, unknown>)[k];
      }
      return out;
    },
    async set(items: Record<string, unknown>) {
      const changes: Changes = {};
      for (const [k, v] of Object.entries(items)) {
        changes[k] = { oldValue: read(area, k), newValue: v };
        try {
          localStorage.setItem(`${PREFIX}${area}:${k}`, JSON.stringify(v));
        } catch {
          throw new Error('Browser storage is full');
        }
      }
      emit(changes, area);
    },
    async remove(keys: string | string[]) {
      const changes: Changes = {};
      for (const k of typeof keys === 'string' ? [keys] : keys) {
        changes[k] = { oldValue: read(area, k) };
        localStorage.removeItem(`${PREFIX}${area}:${k}`);
      }
      emit(changes, area);
    },
  };
}

// Changes made in another tab.
window.addEventListener('storage', (e) => {
  const m = e.key?.match(/^vidioma:(local|sync):(.+)$/);
  if (!m) return;
  emit({ [m[2]]: { oldValue: e.oldValue ? JSON.parse(e.oldValue) : undefined, newValue: e.newValue ? JSON.parse(e.newValue) : undefined } }, m[1]);
});

async function handle(msg: BgMessage): Promise<unknown> {
  switch (msg.type) {
    case 'translate': {
      const [settings, secrets] = await Promise.all([loadSettings(), loadSecrets()]);
      return translate(msg.lines, msg.from, msg.to, settings, secrets, msg.title, msg.context);
    }
    case 'lookup': {
      const [settings, secrets] = await Promise.all([loadSettings(), loadSecrets()]);
      return lookup(msg, settings, secrets);
    }
    case 'analyze': {
      const b = baseLang(msg.lang);
      if (b === 'ja') {
        const { analyzeJapanese } = await import('../text/japanese');
        return { lines: await analyzeJapanese(msg.lines, new URL('dict/', document.baseURI).href) };
      }
      if (b === 'zh') {
        const { analyzeChinese } = await import('../text/chinese');
        return { lines: msg.lines.map(analyzeChinese) };
      }
      return { lines: msg.lines.map((l) => analyzeLocal(l, msg.lang)) };
    }
    case 'ai:status': {
      const secrets = await loadSecrets();
      return { claude: !!secrets.claudeKey, deepl: false, stt: false };
    }
    default:
      throw new Error(`Not available in the web version: ${msg.type}`);
  }
}

const shim = {
  storage: { local: storageArea('local'), sync: storageArea('sync'), onChanged: { addListener: (l: Listener) => listeners.add(l), removeListener: (l: Listener) => listeners.delete(l) } },
  runtime: {
    getURL: (p: string) => new URL(p, document.baseURI).href,
    sendMessage: async (msg: BgMessage) => {
      try {
        return { ok: true, data: await handle(msg) };
      } catch (e) {
        return { ok: false, error: errorMessage(e) };
      }
    },
    onMessage: { addListener() {}, removeListener() {} },
    openOptionsPage() {},
  },
  i18n: { getUILanguage: () => navigator.language || 'en', getMessage: () => '' },
  permissions: { contains: async () => true, request: async () => true },
  tabs: { create: ({ url }: { url: string }) => window.open(url, '_blank') },
};

// Chrome browsers already define a (mostly empty) window.chrome: replace it.
Object.defineProperty(globalThis, 'chrome', { value: shim, writable: true, configurable: true });

export {};
