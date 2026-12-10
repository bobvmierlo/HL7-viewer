import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Profile } from '@hl7-viewer/hl7v2-profiles';
import { downloadText } from '../files';
import { isBuiltIn, localized } from '../profiles';

interface Props {
  profiles: Profile[];
  active: string[];
  onToggle: (id: string, on: boolean) => void;
  /** Returns an error text when the file is not a valid profile. */
  onImport: (text: string) => string | undefined;
  onRemove: (id: string) => void;
}

/** Choice of profiles (overlays on the HL7 standard) and import/export of own profiles. */
export function ProfileMenu({ profiles, active, onToggle, onImport, onRemove }: Props) {
  const { t, i18n } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | undefined>();
  const lang = i18n.language;
  const count = active.filter((id) => profiles.some((p) => p.id === id)).length;

  const importFile = async (file: File) => {
    const problem = onImport(await file.text());
    setError(problem ? t('profiles.importError', { reason: problem }) : undefined);
  };

  return (
    <details className="relative text-sm" data-testid="profiles">
      <summary className="cursor-pointer list-none rounded border border-slate-300 px-2 py-1 select-none hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
        {t('profiles.button', { count })}
      </summary>
      <div className="absolute right-0 z-20 mt-1 w-96 max-w-[90vw] space-y-3 rounded-md border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900">
        <p className="text-xs text-slate-600 dark:text-slate-400">{t('profiles.intro')}</p>
        <ul className="space-y-2">
          {profiles.map((p) => (
            <li key={p.id} className="flex items-start gap-2">
              <input
                id={`profile-${p.id}`}
                type="checkbox"
                className="mt-1"
                checked={active.includes(p.id)}
                onChange={(e) => onToggle(p.id, e.target.checked)}
                data-testid={`profile-${p.id}`}
              />
              <label htmlFor={`profile-${p.id}`} className="min-w-0 flex-1">
                <span className="font-medium">{localized(p.name, lang)}</span>
                {!isBuiltIn(p.id) && (
                  <span className="ml-2 rounded bg-slate-100 px-1 text-[10px] text-slate-600 uppercase dark:bg-slate-800 dark:text-slate-300">
                    {t('profiles.own')}
                  </span>
                )}
                {p.description && (
                  <span className="block text-xs text-slate-600 dark:text-slate-400">
                    {localized(p.description, lang)}
                  </span>
                )}
                {p.versions && (
                  <span className="block text-[11px] text-slate-500">
                    {t('profiles.versions', { versions: p.versions.join(', ') })}
                  </span>
                )}
              </label>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  className="rounded px-1 text-xs text-teal-800 hover:underline dark:text-teal-300"
                  onClick={() =>
                    downloadText(`${p.id}.json`, JSON.stringify(p, null, 2), 'application/json')
                  }
                  title={t('profiles.export')}
                >
                  {t('profiles.export')}
                </button>
                {!isBuiltIn(p.id) && (
                  <button
                    type="button"
                    className="rounded px-1 text-xs text-red-700 hover:underline dark:text-red-400"
                    onClick={() => onRemove(p.id)}
                    data-testid={`profile-remove-${p.id}`}
                  >
                    {t('profiles.remove')}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
        <div className="space-y-1 border-t border-slate-200 pt-2 dark:border-slate-700">
          <button
            type="button"
            className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            onClick={() => fileRef.current?.click()}
          >
            {t('profiles.import')}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            data-testid="profile-import"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void importFile(file);
            }}
          />
          {error && (
            <p className="text-xs text-red-700 dark:text-red-400" role="alert">
              {error}
            </p>
          )}
          <p className="text-[11px] text-slate-500">{t('profiles.storageNote')}</p>
        </div>
      </div>
    </details>
  );
}
