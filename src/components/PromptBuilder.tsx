import { useState } from 'react';
import { BarChart3, Check, MessageSquareText, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  MAX_POLL_OPTIONS,
  MAX_PROMPTS,
  MAX_PROMPT_OPTION,
  MAX_PROMPT_QUESTION,
  MIN_POLL_OPTIONS,
  makePromptId,
  type PromptDef,
  type PromptKind,
} from '../lib/prompts';

interface PromptBuilderProps {
  prompts: PromptDef[];
  onSave: (prompts: PromptDef[]) => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * Reader-facing builder for the questions every writer sees under the composer.
 * Polls have 2–6 options; written questions accept a short answer.
 */
export function PromptBuilder({ prompts, onSave }: PromptBuilderProps) {
  const [editing, setEditing] = useState<PromptDef | null>(null);
  const [isNew, setIsNew] = useState<boolean>(false);
  const [question, setQuestion] = useState<string>('');
  const [kind, setKind] = useState<PromptKind>('poll');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [required, setRequired] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  const atLimit = prompts.length >= MAX_PROMPTS;
  const disabled = busy;

  const startNew = (nextKind: PromptKind) => {
    setEditing({ id: makePromptId(), kind: nextKind, question: '', options: [], required: true });
    setIsNew(true);
    setQuestion('');
    setKind(nextKind);
    setOptions(nextKind === 'poll' ? ['', ''] : []);
    setRequired(true);
    setError(null);
  };

  const startEdit = (prompt: PromptDef) => {
    setEditing(prompt);
    setIsNew(false);
    setQuestion(prompt.question);
    setKind(prompt.kind);
    setOptions(prompt.kind === 'poll' ? [...prompt.options] : []);
    setRequired(prompt.required);
    setError(null);
  };

  const cancel = () => {
    setEditing(null);
    setError(null);
  };

  const setOption = (index: number, value: string) => {
    setOptions((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  };

  const addOption = () => {
    setOptions((prev) => (prev.length >= MAX_POLL_OPTIONS ? prev : [...prev, '']));
  };

  const removeOption = (index: number) => {
    setOptions((prev) => (prev.length <= MIN_POLL_OPTIONS ? prev : prev.filter((_, idx) => idx !== index)));
  };

  const handleSave = async () => {
    if (!editing) return;
    const cleanedQuestion = question.trim().slice(0, MAX_PROMPT_QUESTION);
    if (!cleanedQuestion) {
      setError('Write the question first.');
      return;
    }
    let cleanedOptions: string[] = [];
    if (kind === 'poll') {
      const unique: string[] = [];
      for (const raw of options) {
        const value = raw.trim().slice(0, MAX_PROMPT_OPTION);
        if (value && !unique.includes(value)) unique.push(value);
        if (unique.length >= MAX_POLL_OPTIONS) break;
      }
      if (unique.length < MIN_POLL_OPTIONS) {
        setError('A poll needs at least 2 different options.');
        return;
      }
      cleanedOptions = unique;
    }
    const next: PromptDef = {
      id: editing.id,
      kind,
      question: cleanedQuestion,
      options: kind === 'poll' ? cleanedOptions : [],
      required,
    };
    const list = isNew
      ? [...prompts, next].slice(0, MAX_PROMPTS)
      : prompts.map((item) => (item.id === next.id ? next : item));
    setBusy(true);
    setError(null);
    try {
      await onSave(list);
      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that question.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (disabled) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(prompts.filter((item) => item.id !== id));
      if (editing?.id === id) setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove that question.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 w-full">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled || atLimit}
          onClick={() => startNew('poll')}
          className="btn-secondary btn-sm"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add poll</span>
        </button>
        <button
          type="button"
          disabled={disabled || atLimit}
          onClick={() => startNew('text')}
          className="btn-secondary btn-sm"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add question</span>
        </button>
        <span className="text-xs font-medium text-[#0A0A0A]/70 tnum">
          {prompts.length}/{MAX_PROMPTS}
        </span>
      </div>

      {atLimit && !editing && (
        <p className="text-xs text-[#0A0A0A]/70">
          That’s the limit for one link. Remove a question to add another.
        </p>
      )}

      {prompts.length === 0 && !editing && (
        <div className="flex flex-col items-center gap-2.5 border-2 border-dashed border-[#0A0A0A]/35 bg-[#FAFAFA] p-5 text-center">
          <span className="flex h-11 w-11 items-center justify-center border-2 border-[#0A0A0A] bg-[#F3ACF0] text-[#0A0A0A] shadow-[3px_3px_0_#0A0A0A]">
            <MessageSquareText className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold text-[#0A0A0A]">No questions yet.</p>
          <p className="text-xs leading-relaxed text-[#0A0A0A]/70">
            Add a poll or a short question and every writer who opens your link will see it
            under their note.
          </p>
        </div>
      )}

      {prompts.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {prompts.map((prompt) => (
            <li
              key={prompt.id}
              className="border-2 border-[#0A0A0A] bg-[#FFFFFF] p-3.5 flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#0A0A0A] bg-[#F3ACF0] text-[10px] font-bold uppercase tracking-wide text-[#0A0A0A]">
                    {prompt.kind === 'poll' ? (
                      <BarChart3 className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <MessageSquareText className="w-3 h-3" aria-hidden="true" />
                    )}
                    {prompt.kind === 'poll' ? 'Poll' : 'Question'}
                  </span>
                  <span
                    className={`px-2 py-0.5 border border-[#0A0A0A] text-[10px] font-bold uppercase tracking-wide ${
                      prompt.required ? 'bg-[#FFE17D]' : 'bg-[#F4F4F5] text-[#0A0A0A]/70'
                    }`}
                  >
                    {prompt.required ? 'Required' : 'Optional'}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => startEdit(prompt)}
                    className="inline-flex w-8 h-8 items-center justify-center border border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A] transition-transform hover:-translate-y-0.5 disabled:opacity-40"
                    aria-label={`Edit question: ${prompt.question}`}
                    title="Edit"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => void handleDelete(prompt.id)}
                    className="inline-flex w-8 h-8 items-center justify-center border border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A] transition-transform hover:-translate-y-0.5 hover:bg-[#FF5A5A] disabled:opacity-40"
                    aria-label={`Remove question: ${prompt.question}`}
                    title="Remove"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <p className="text-sm font-semibold text-[#0A0A0A] break-words">{prompt.question}</p>
              {prompt.kind === 'poll' && (
                <div className="flex flex-wrap gap-1.5">
                  {prompt.options.map((option, index) => (
                    <span
                      key={option}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 border border-[#0A0A0A] bg-[#F4F4F5] text-[11px] font-medium text-[#0A0A0A]"
                    >
                      <span className="font-bold opacity-50" aria-hidden="true">
                        {OPTION_LETTERS[index] ?? index + 1}
                      </span>
                      {option}
                    </span>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <div className="sheet-in border-2 border-[#0A0A0A] bg-[#FFFFFF] p-4 md:p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-sm font-bold uppercase tracking-[0.12em] text-[#0A0A0A]">
              {isNew ? 'New prompt' : 'Edit prompt'}
            </h4>
            <button
              type="button"
              onClick={cancel}
              className="inline-flex w-8 h-8 items-center justify-center border border-[#0A0A0A] bg-[#FFFFFF]"
              aria-label="Close prompt editor"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center">
            <button
              type="button"
              className="seg-btn"
              aria-pressed={kind === 'poll'}
              onClick={() => {
                setKind('poll');
                setOptions((prev) => (prev.length >= 2 ? prev : ['', '']));
                setError(null);
              }}
            >
              <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Poll</span>
            </button>
            <button
              type="button"
              className="seg-btn"
              aria-pressed={kind === 'text'}
              onClick={() => {
                setKind('text');
                setError(null);
              }}
            >
              <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Short answer</span>
            </button>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#0A0A0A]">Question</span>
            <input
              type="text"
              value={question}
              maxLength={MAX_PROMPT_QUESTION}
              disabled={disabled}
              onChange={(e) => {
                setQuestion(e.target.value);
                if (error) setError(null);
              }}
              placeholder={
                kind === 'poll'
                  ? 'e.g. What should we do first?'
                  : 'e.g. What’s one thing I should do in 2027?'
              }
              className="field h-11 px-3 text-base"
            />
            <span className="text-[11px] text-[#0A0A0A]/70 text-right tnum">
              {question.length}/{MAX_PROMPT_QUESTION}
            </span>
          </label>

          {kind === 'poll' ? (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-[#0A0A0A]">
                Options <span className="font-normal opacity-60">(2 to {MAX_POLL_OPTIONS})</span>
              </span>
              <div className="flex flex-col gap-2">
                {options.map((option, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <span
                      className="inline-flex w-7 h-7 shrink-0 items-center justify-center border border-[#0A0A0A] bg-[#F4F4F5] text-[11px] font-bold"
                      aria-hidden="true"
                    >
                      {OPTION_LETTERS[index] ?? index + 1}
                    </span>
                    <input
                      type="text"
                      value={option}
                      maxLength={MAX_PROMPT_OPTION}
                      disabled={disabled}
                      onChange={(e) => setOption(index, e.target.value)}
                      placeholder={`Option ${index + 1}`}
                      aria-label={`Poll option ${index + 1}`}
                      className="field h-10 px-3 text-base flex-1 min-w-0"
                    />
                    <button
                      type="button"
                      disabled={disabled || options.length <= MIN_POLL_OPTIONS}
                      onClick={() => removeOption(index)}
                      className="inline-flex w-8 h-8 shrink-0 items-center justify-center border border-[#0A0A0A] bg-[#FFFFFF] disabled:opacity-35"
                      aria-label={`Remove option ${index + 1}`}
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={disabled || options.length >= MAX_POLL_OPTIONS}
                onClick={addOption}
                className="inline-flex items-center gap-1.5 self-start text-xs font-semibold text-[#0A0A0A] underline underline-offset-2 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add option
              </button>
            </div>
          ) : (
            <p className="text-xs text-[#0A0A0A]/70 leading-relaxed border border-[#0A0A0A]/20 bg-[#F4F4F5] px-3 py-2.5">
              Writers get a short text box (up to 200 characters) for this one.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#0A0A0A]/20 pt-3">
            <button
              type="button"
              role="switch"
              aria-checked={required}
              disabled={disabled}
              onClick={() => setRequired((v) => !v)}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#0A0A0A] cursor-pointer"
            >
              <span
                className="w-9 h-5 border border-[#0A0A0A] relative inline-block transition-colors"
                style={{ backgroundColor: required ? '#0A0A0A' : '#FFFFFF' }}
                aria-hidden="true"
              >
                <span
                  className="block w-3.5 h-3.5 absolute top-[2px] transition-transform duration-200"
                  style={{
                    backgroundColor: required ? 'var(--sodium)' : '#0A0A0A',
                    transform: required ? 'translateX(20px)' : 'translateX(2px)',
                  }}
                />
              </span>
              <span>Writers must answer this</span>
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={disabled} onClick={cancel} className="btn-secondary btn-sm">
                Cancel
              </button>
              <button type="button" disabled={disabled} onClick={() => void handleSave()} className="btn-primary btn-sm">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{busy ? 'Saving…' : 'Save prompt'}</span>
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="border border-[#0A0A0A] bg-[#FF5A5A] px-3 py-2 text-xs font-semibold text-[#0A0A0A]"
            >
              {error}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
