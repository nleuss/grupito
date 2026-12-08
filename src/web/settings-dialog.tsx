// Settings for the web-app build (the extension has its own options page): languages, provider,
// Claude key, and vocabulary export / backup (same backup format as the extension, so words can
// move between the tablet and the computer).
import { useEffect, useState } from 'preact/hooks';
import type { Secrets, Settings, TranslationProvider } from '../shared/types';
import { loadSecrets, saveSecrets } from '../shared/settings';
import { importVocab, listVocab } from '../shared/vocab';
import { downloadBlob, errorMessage, safeFilename } from '../shared/util';
import { t } from '../ui/i18n';
import { CLAUDE_MODELS } from '../background/claude-models';
import { LanguageSelect, toast } from '../pages/shared';

export function WebSettings({ settings, patch, onClose }: { settings: Settings; patch: (p: Partial<Settings>) => Promise<void>; onClose: () => void }) {
  const [secrets, setSecrets] = useState<Secrets | null>(null);
  const [key, setKey] = useState('');
  const [count, setCount] = useState(0);
  useEffect(() => {
    loadSecrets().then((s) => {
      setSecrets(s);
      setKey(s.claudeKey);
    });
    listVocab().then((v) => setCount(v.length));
  }, []);

  const exportApkg = async () => {
    try {
      const [{ buildApkg }, { vocabToFields, vocabTags }] = await Promise.all([import('../export/apkg'), import('../export/anki-model')]);
      const items = await listVocab();
      const bytes = await buildApkg(settings.ankiDeck || 'Vidioma', items.map((v) => ({ fields: vocabToFields(v), tags: vocabTags(v) })));
      downloadBlob(new Blob([bytes], { type: 'application/octet-stream' }), `${safeFilename(settings.ankiDeck || 'Vidioma')}.apkg`);
    } catch (e) {
      toast(errorMessage(e), true);
    }
  };
  const exportCsv = async () => {
    const { vocabToCsv } = await import('../export/csv');
    downloadBlob(new Blob([vocabToCsv(await listVocab())], { type: 'text/csv;charset=utf-8' }), `vidioma-${new Date().toISOString().slice(0, 10)}.csv`);
  };
  const backup = async () => {
    const data = { app: 'vidioma', version: 1, exportedAt: new Date().toISOString(), settings, vocabulary: await listVocab() };
    downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `vidioma-backup-${new Date().toISOString().slice(0, 10)}.json`);
  };
  const restore = async (file?: File) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const n = Array.isArray(data.vocabulary) ? await importVocab(data.vocabulary) : 0;
      toast(t('imported', n));
      setCount((await listVocab()).length);
    } catch (e) {
      toast(errorMessage(e), true);
    }
  };

  const providers: { id: TranslationProvider; label: string }[] = [
    { id: 'auto', label: t('providerAuto') },
    { id: 'google', label: t('providerGoogle') },
    { id: 'claude', label: t('providerClaude') },
  ];
  if (__TEST__) providers.push({ id: 'mock', label: 'Mock (test build)' });

  return (
    <div class="modal-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="modal card" role="dialog" aria-label={t('settingsTitle')}>
        <div class="row">
          <h2>{t('settingsTitle')}</h2>
          <span class="spacer" />
          <button class="btn ghost" onClick={onClose} aria-label={t('close')}>
            ✕
          </button>
        </div>
        <label class="field">
          <span>{t('learning')}</span>
          <LanguageSelect value={settings.targetLang} onChange={(v) => patch({ targetLang: v })} />
        </label>
        <label class="field">
          <span>{t('native')}</span>
          <LanguageSelect value={settings.nativeLang} onChange={(v) => patch({ nativeLang: v })} />
        </label>
        <label class="field">
          <span>{t('uiLanguage')}</span>
          <select class="input" value={settings.uiLang} onChange={(e) => patch({ uiLang: (e.target as HTMLSelectElement).value as Settings['uiLang'] })}>
            <option value="auto">{t('uiAuto')}</option>
            <option value="en">English</option>
            <option value="es">Español</option>
          </select>
        </label>
        <label class="field">
          <span>{t('provider')}</span>
          <select class="input" value={settings.translationProvider} onChange={(e) => patch({ translationProvider: (e.target as HTMLSelectElement).value as TranslationProvider })}>
            {providers.map((p) => (
              <option value={p.id}>{p.label}</option>
            ))}
          </select>
        </label>
        <label class="field">
          <span>{t('claudeKey')}</span>
          <input
            class="input"
            type="password"
            autoComplete="off"
            placeholder="sk-ant-…"
            value={key}
            onInput={(e) => setKey((e.target as HTMLInputElement).value)}
            onBlur={async () => {
              if (secrets && key.trim() !== secrets.claudeKey) {
                setSecrets(await saveSecrets({ claudeKey: key.trim() }));
                toast(t('savedSettings'));
              }
            }}
          />
          <span class="muted small">{t('webKeyHint')}</span>
        </label>
        <label class="field">
          <span>{t('claudeModel')}</span>
          <select class="input" value={settings.claudeModel} onChange={(e) => patch({ claudeModel: (e.target as HTMLSelectElement).value })}>
            {CLAUDE_MODELS.map((m) => (
              <option value={m.id}>{m.label}</option>
            ))}
          </select>
        </label>
        <div class="field">
          <span>
            {t('vocabTitle')} ({count})
          </span>
          <div class="row wrap">
            <button class="btn small" disabled={!count} onClick={exportApkg}>
              {t('exportApkg')}
            </button>
            <button class="btn small" disabled={!count} onClick={exportCsv}>
              {t('exportCsv')}
            </button>
            <button class="btn small" onClick={backup}>
              ⬇ {t('exportData')}
            </button>
            <label class="btn small">
              ⬆ {t('importData')}
              <input type="file" accept="application/json,.json" hidden onChange={(e) => restore((e.target as HTMLInputElement).files?.[0])} />
            </label>
          </div>
          <span class="muted small">{t('webSyncHint')}</span>
        </div>
      </div>
    </div>
  );
}
