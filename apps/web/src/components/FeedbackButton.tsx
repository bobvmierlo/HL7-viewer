import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  findInContact,
  findPersonalText,
  MAX_CONTACT,
  MAX_MESSAGE,
  readFeedback,
  sendFeedback,
  type Finding,
  type SendResult,
} from '../feedback';

const field =
  'mt-1 block w-full rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950';
const plain = {
  // Extended spelling checks send text to the maker of the browser.
  spellCheck: false,
  autoCorrect: 'off',
};

/**
 * Header button with a feedback form. The text is checked for patient data before it is sent; when
 * something is found, nothing leaves the browser.
 */
export function FeedbackButton({
  className,
  known,
}: {
  className: string;
  /** Personal values in the opened messages, which may not occur in the feedback. */
  known: () => string[];
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [found, setFound] = useState<Finding[]>([]);
  const [state, setState] = useState<'editing' | 'sending' | SendResult>('editing');

  const open = () => {
    if (state !== 'sending') setState('editing');
    setFound([]);
    dialog.current?.showModal();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (state === 'sending') return;
    const personal = [...findPersonalText(message, new Date(), known()), ...findInContact(contact)];
    setFound(personal);
    if (personal.length) return setState('personal');
    const feedback = readFeedback({ message, contact });
    if (!feedback) return setState('failed');
    setState('sending');
    const result = await sendFeedback(feedback);
    setState(result);
    if (result === 'sent') {
      setMessage('');
      setContact('');
    }
  };

  const problem = state === 'personal' || state === 'full' || state === 'failed';
  return (
    <>
      <button type="button" className={className} onClick={open} data-testid="feedback-open">
        {t('feedback.link')}
      </button>
      <dialog
        ref={dialog}
        data-testid="feedback"
        aria-labelledby="feedback-title"
        className="m-auto max-h-[85vh] w-[32rem] max-w-[95vw] rounded-lg border border-slate-200 bg-white p-0 text-sm text-slate-800 shadow-xl backdrop:bg-slate-900/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
      >
        <div className="space-y-3 p-5">
          <div className="flex items-start justify-between gap-4">
            <h2 id="feedback-title" className="text-lg font-semibold">
              {t('feedback.title')}
            </h2>
            <button
              type="button"
              className="rounded px-2 py-0.5 text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              onClick={() => dialog.current?.close()}
              aria-label={t('feedback.close')}
            >
              ✕
            </button>
          </div>
          {state === 'sent' ? (
            <p role="status" data-testid="feedback-sent">
              {t('feedback.sent')}
            </p>
          ) : (
            <form className="space-y-3" onSubmit={(e) => void submit(e)}>
              <p>{t('feedback.intro')}</p>
              <label className="block font-medium">
                {t('feedback.message')}
                <textarea
                  {...plain}
                  className={`${field} font-normal`}
                  rows={6}
                  required
                  maxLength={MAX_MESSAGE}
                  autoComplete="off"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  aria-invalid={state === 'personal'}
                  aria-describedby="feedback-privacy"
                  data-testid="feedback-message"
                />
              </label>
              <label className="block font-medium">
                {t('feedback.contact')}
                <input
                  {...plain}
                  type="email"
                  className={`${field} font-normal`}
                  maxLength={MAX_CONTACT}
                  autoComplete="email"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  data-testid="feedback-contact"
                />
              </label>
              <p id="feedback-privacy" className="text-xs text-slate-600 dark:text-slate-400">
                {t('feedback.privacy')}
              </p>
              {problem && (
                <div
                  role="alert"
                  className="space-y-1 rounded-md border border-red-300 bg-red-50 px-3 py-2 dark:border-red-800 dark:bg-red-950"
                  data-testid="feedback-problem"
                >
                  <p>{t(`feedback.problem.${state}`)}</p>
                  {found.length > 0 && (
                    <ul className="list-disc pl-5">
                      {found.map((f) => (
                        <li key={f.text}>
                          {t(`feedback.kinds.${f.kind}`)}:{' '}
                          <span className="font-mono text-xs break-all">
                            {f.text.length > 60 ? `${f.text.slice(0, 60)}…` : f.text}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <button
                type="submit"
                disabled={state === 'sending'}
                className="rounded bg-teal-700 px-3 py-1.5 font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                data-testid="feedback-send"
              >
                {t(state === 'sending' ? 'feedback.sending' : 'feedback.send')}
              </button>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
