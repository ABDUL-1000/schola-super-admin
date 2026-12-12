import React from 'react';
import { ArrowDown, ArrowUp, Copy, Plus, Trash2, Volume2 } from 'lucide-react';
import { Button, Field, Input, Select, Textarea, cx } from '@/components/ui';

/**
 * Lesson steps in the builder. Same shapes as the server (services/learning/steps.ts).
 * Spoken fields (the guide's words, prompts, hints, sounds) are voiced when the lesson is published.
 */

export interface Choice {
  label?: string;
  image?: string;
  sound?: string;
}
export type Step =
  | { id: string; type: 'say'; text: string; show?: string; image?: string }
  | { id: string; type: 'choose'; prompt: string; show?: string; image?: string; choices: Choice[]; answer: number; hint?: string; skill?: string }
  | { id: string; type: 'match'; prompt: string; pairs: { left: string; right: string }[]; skill?: string }
  | { id: string; type: 'trace'; prompt: string; letter: string; skill?: string }
  | { id: string; type: 'build'; prompt: string; word: string; extra?: string; skill?: string }
  | { id: string; type: 'speak'; prompt: string; expect: string; image?: string; skill?: string }
  | { id: string; type: 'quiz'; question: string; options: string[]; answer: number; explain?: string; skill?: string }
  | { id: string; type: 'note'; title?: string; body: string; image?: string }
  | { id: string; type: 'page'; text: string; image?: string };
export type StepType = Step['type'];

export const STEP_INFO: Record<StepType, { label: string; help: string; kids: boolean; students: boolean }> = {
  say: { label: 'Show & say', help: 'A big letter, word or picture, and what the guide says about it.', kids: true, students: true },
  choose: { label: 'Tap the right one', help: 'Listen, look or count, then tap the right picture or word. Also for sound matching.', kids: true, students: true },
  match: { label: 'Match pairs', help: 'Drag each item to its partner, e.g. a letter to a picture.', kids: true, students: true },
  trace: { label: 'Trace', help: 'Trace a letter or number with a finger.', kids: true, students: false },
  build: { label: 'Build the word', help: 'The guide says a word; the child puts the letters in order.', kids: true, students: true },
  speak: { label: 'Say it', help: 'The child says a word or sentence and the app listens.', kids: true, students: true },
  quiz: { label: 'Quiz question', help: 'Multiple choice with an explanation.', kids: false, students: true },
  note: { label: 'Lesson note', help: 'A short note for students to read, with an optional picture.', kids: false, students: true },
  page: { label: 'Story page', help: 'A storybook page, read aloud with each word lighting up.', kids: true, students: true },
};

const newId = () => Math.random().toString(36).slice(2, 10);

export function blankStep(type: StepType): Step {
  const id = newId();
  switch (type) {
    case 'say':
      return { id, type, text: '', show: '', image: '' };
    case 'choose':
      return { id, type, prompt: '', choices: [{ label: '' }, { label: '' }], answer: 0 };
    case 'match':
      return { id, type, prompt: 'Match each one to its partner', pairs: [{ left: '', right: '' }, { left: '', right: '' }] };
    case 'trace':
      return { id, type, prompt: 'Trace the letter with your finger', letter: '' };
    case 'build':
      return { id, type, prompt: '', word: '' };
    case 'speak':
      return { id, type, prompt: 'Now you say it!', expect: '' };
    case 'quiz':
      return { id, type, question: '', options: ['', '', '', ''], answer: 0 };
    case 'note':
      return { id, type, title: '', body: '' };
    case 'page':
      return { id, type, text: '', image: '' };
  }
}

export const copyStep = (s: Step): Step => ({ ...JSON.parse(JSON.stringify(s)), id: newId() });

/** One-line summary for the step list. */
export function stepSummary(s: Step): string {
  switch (s.type) {
    case 'say':
      return [s.show, s.text].filter(Boolean).join(' · ');
    case 'choose':
    case 'match':
    case 'trace':
    case 'build':
    case 'speak':
      return s.prompt;
    case 'quiz':
      return s.question;
    case 'note':
      return s.title || s.body.slice(0, 80);
    case 'page':
      return s.text;
  }
}

/** A text box with a "hear it" button, for anything the guide says. */
const Spoken: React.FC<{ label: string; value: string; onChange: (v: string) => void; onHear: (t: string) => void; hint?: string; long?: boolean; placeholder?: string }> = ({ label, value, onChange, onHear, hint, long, placeholder }) => (
  <Field label={label} hint={hint}>
    <div className="flex items-start gap-2">
      {long ? (
        <Textarea rows={3} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
      <Button variant="secondary" type="button" title="Hear it" aria-label="Hear it" disabled={!value.trim()} onClick={() => onHear(value)} className="shrink-0 px-3">
        <Volume2 className="size-4" />
      </Button>
    </div>
  </Field>
);

const SkillField: React.FC<{ value?: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <Field label="Skill (optional)" hint='What this checks, e.g. "sound:s", "count:5", "word:cat". Mistakes come back in later lessons and show in parent reports.'>
    <Input value={value ?? ''} placeholder="sound:s" onChange={(e) => onChange(e.target.value)} />
  </Field>
);

const ImageField: React.FC<{ value?: string; onChange: (v: string) => void; label?: string }> = ({ value, onChange, label = 'Picture (optional)' }) => (
  <Field label={label} hint="An emoji (🐍 🥭 🚌) or a picture link.">
    <Input value={value ?? ''} placeholder="🐍" onChange={(e) => onChange(e.target.value)} />
  </Field>
);

/** Small list controls: move up/down, remove. */
const RowTools: React.FC<{ i: number; n: number; min: number; onMove: (to: number) => void; onRemove: () => void }> = ({ i, n, min, onMove, onRemove }) => (
  <div className="flex shrink-0 gap-1">
    <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800" disabled={i === 0} onClick={() => onMove(i - 1)} aria-label="Move up">
      <ArrowUp className="size-4" />
    </button>
    <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800" disabled={i === n - 1} onClick={() => onMove(i + 1)} aria-label="Move down">
      <ArrowDown className="size-4" />
    </button>
    <button type="button" className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 dark:hover:bg-red-950/40" disabled={n <= min} onClick={onRemove} aria-label="Remove">
      <Trash2 className="size-4" />
    </button>
  </div>
);

const move = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
};

/** The form for one step. */
export const StepForm: React.FC<{ step: Step; onChange: (s: Step) => void; onHear: (t: string) => void }> = ({ step, onChange, onHear }) => {
  const set = (patch: Partial<Step>) => onChange({ ...step, ...patch } as Step);
  switch (step.type) {
    case 'say':
      return (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Big text (optional)" hint="The letter, word or number shown large, e.g. s">
              <Input value={step.show ?? ''} onChange={(e) => set({ show: e.target.value })} />
            </Field>
            <ImageField value={step.image} onChange={(v) => set({ image: v })} />
          </div>
          <Spoken label="What the guide says" value={step.text} onChange={(v) => set({ text: v })} onHear={onHear} long placeholder="This is the snake sound. Sss!" />
        </div>
      );

    case 'choose': {
      const choices = step.choices;
      const setChoice = (i: number, c: Partial<Choice>) => set({ choices: choices.map((x, j) => (j === i ? { ...x, ...c } : x)) });
      return (
        <div className="space-y-4">
          <Spoken label="Question (spoken)" value={step.prompt} onChange={(v) => set({ prompt: v })} onHear={onHear} placeholder="Tap the picture that starts with sss" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Big text above the choices (optional)">
              <Input value={step.show ?? ''} onChange={(e) => set({ show: e.target.value })} />
            </Field>
            <ImageField value={step.image} onChange={(v) => set({ image: v })} label="Picture above the choices (optional)" />
          </div>
          <div className="space-y-2">
            <div className="text-sm font-medium text-slate-700 dark:text-slate-200">Choices: tick the right one</div>
            {choices.map((c, i) => (
              <div key={i} className={cx('flex flex-wrap items-center gap-2 rounded-lg border p-2', step.answer === i ? 'border-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30' : 'border-slate-200 dark:border-slate-700')}>
                <input type="radio" name={`ans-${step.id}`} className="size-4 accent-emerald-600" checked={step.answer === i} onChange={() => set({ answer: i })} aria-label={`Choice ${i + 1} is right`} />
                <Input className="w-28 flex-1" placeholder="Word" value={c.label ?? ''} onChange={(e) => setChoice(i, { label: e.target.value })} />
                <Input className="w-24" placeholder="🐍" value={c.image ?? ''} onChange={(e) => setChoice(i, { image: e.target.value })} />
                <Input className="w-36 flex-1" placeholder="Sound when tapped (optional)" value={c.sound ?? ''} onChange={(e) => setChoice(i, { sound: e.target.value })} />
                <RowTools
                  i={i}
                  n={choices.length}
                  min={2}
                  onMove={(to) => set({ choices: move(choices, i, to), answer: step.answer === i ? to : step.answer === to ? i : step.answer })}
                  onRemove={() => set({ choices: choices.filter((_, j) => j !== i), answer: step.answer === i ? 0 : step.answer > i ? step.answer - 1 : step.answer })}
                />
              </div>
            ))}
            {choices.length < 6 && (
              <Button variant="ghost" size="sm" type="button" onClick={() => set({ choices: [...choices, { label: '' }] })}>
                <Plus className="size-4" /> Add a choice
              </Button>
            )}
          </div>
          <Spoken label="Hint after a wrong try (optional)" value={step.hint ?? ''} onChange={(v) => set({ hint: v })} onHear={onHear} placeholder="Listen again: sss, like a snake" />
          <SkillField value={step.skill} onChange={(v) => set({ skill: v })} />
        </div>
      );
    }

    case 'match': {
      const pairs = step.pairs;
      return (
        <div className="space-y-4">
          <Spoken label="Instruction (spoken)" value={step.prompt} onChange={(v) => set({ prompt: v })} onHear={onHear} />
          <div className="space-y-2">
            <div className="text-sm font-medium text-slate-700 dark:text-slate-200">Pairs (words or emojis)</div>
            {pairs.map((p, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input placeholder="s" value={p.left} onChange={(e) => set({ pairs: pairs.map((x, j) => (j === i ? { ...x, left: e.target.value } : x)) })} />
                <span className="text-slate-400">↔</span>
                <Input placeholder="🐍" value={p.right} onChange={(e) => set({ pairs: pairs.map((x, j) => (j === i ? { ...x, right: e.target.value } : x)) })} />
                <RowTools i={i} n={pairs.length} min={2} onMove={(to) => set({ pairs: move(pairs, i, to) })} onRemove={() => set({ pairs: pairs.filter((_, j) => j !== i) })} />
              </div>
            ))}
            {pairs.length < 5 && (
              <Button variant="ghost" size="sm" type="button" onClick={() => set({ pairs: [...pairs, { left: '', right: '' }] })}>
                <Plus className="size-4" /> Add a pair
              </Button>
            )}
          </div>
          <SkillField value={step.skill} onChange={(v) => set({ skill: v })} />
        </div>
      );
    }

    case 'trace':
      return (
        <div className="space-y-4">
          <Spoken label="Instruction (spoken)" value={step.prompt} onChange={(v) => set({ prompt: v })} onHear={onHear} />
          <Field label="Letter or number to trace" hint="One or two characters, e.g. s, S or 7">
            <Input className="w-24" maxLength={2} value={step.letter} onChange={(e) => set({ letter: e.target.value })} />
          </Field>
          <SkillField value={step.skill} onChange={(v) => set({ skill: v })} />
        </div>
      );

    case 'build':
      return (
        <div className="space-y-4">
          <Spoken label="Instruction (spoken)" value={step.prompt} onChange={(v) => set({ prompt: v })} onHear={onHear} placeholder="Make the word cat" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Word to build" hint="Letters a–z only. The guide says it too.">
              <Input value={step.word} onChange={(e) => set({ word: e.target.value.toLowerCase().replace(/[^a-z]/g, '') })} />
            </Field>
            <Field label="Extra letters to choose from (optional)" hint="Wrong letters mixed in, e.g. pm">
              <Input value={step.extra ?? ''} onChange={(e) => set({ extra: e.target.value.toLowerCase().replace(/[^a-z]/g, '') })} />
            </Field>
          </div>
          <SkillField value={step.skill} onChange={(v) => set({ skill: v })} />
        </div>
      );

    case 'speak':
      return (
        <div className="space-y-4">
          <Spoken label="Instruction (spoken)" value={step.prompt} onChange={(v) => set({ prompt: v })} onHear={onHear} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Spoken label="What the child should say" value={step.expect} onChange={(v) => set({ expect: v })} onHear={onHear} hint="Checked gently: close is good enough." placeholder="cat" />
            <ImageField value={step.image} onChange={(v) => set({ image: v })} />
          </div>
          <SkillField value={step.skill} onChange={(v) => set({ skill: v })} />
        </div>
      );

    case 'quiz': {
      const options = step.options;
      return (
        <div className="space-y-4">
          <Spoken label="Question" value={step.question} onChange={(v) => set({ question: v })} onHear={onHear} long />
          <div className="space-y-2">
            <div className="text-sm font-medium text-slate-700 dark:text-slate-200">Options: tick the right one</div>
            {options.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="radio" name={`ans-${step.id}`} className="size-4 accent-emerald-600" checked={step.answer === i} onChange={() => set({ answer: i })} aria-label={`Option ${i + 1} is right`} />
                <Input value={o} placeholder={`Option ${String.fromCharCode(65 + i)}`} onChange={(e) => set({ options: options.map((x, j) => (j === i ? e.target.value : x)) })} />
                <RowTools
                  i={i}
                  n={options.length}
                  min={2}
                  onMove={(to) => set({ options: move(options, i, to), answer: step.answer === i ? to : step.answer === to ? i : step.answer })}
                  onRemove={() => set({ options: options.filter((_, j) => j !== i), answer: step.answer === i ? 0 : step.answer > i ? step.answer - 1 : step.answer })}
                />
              </div>
            ))}
            {options.length < 5 && (
              <Button variant="ghost" size="sm" type="button" onClick={() => set({ options: [...options, ''] })}>
                <Plus className="size-4" /> Add an option
              </Button>
            )}
          </div>
          <Field label="Explanation (optional)" hint="Shown after answering.">
            <Textarea rows={3} value={step.explain ?? ''} onChange={(e) => set({ explain: e.target.value })} />
          </Field>
          <SkillField value={step.skill} onChange={(v) => set({ skill: v })} />
        </div>
      );
    }

    case 'note':
      return (
        <div className="space-y-4">
          <Field label="Heading (optional)">
            <Input value={step.title ?? ''} onChange={(e) => set({ title: e.target.value })} />
          </Field>
          <Field label="Note" hint="Short paragraphs. Leave a blank line between paragraphs.">
            <Textarea rows={8} value={step.body} onChange={(e) => set({ body: e.target.value })} />
          </Field>
          <ImageField value={step.image} onChange={(v) => set({ image: v })} label="Diagram or picture (optional)" />
        </div>
      );

    case 'page':
      return (
        <div className="space-y-4">
          <Spoken label="Story text (read aloud)" value={step.text} onChange={(v) => set({ text: v })} onHear={onHear} long placeholder="Sam sat on a mat." />
          <ImageField value={step.image} onChange={(v) => set({ image: v })} />
        </div>
      );
  }
};

/** The list of steps on the left of the editor. */
export const StepList: React.FC<{
  steps: Step[];
  selected: number;
  onSelect: (i: number) => void;
  onMove: (from: number, to: number) => void;
  onCopy: (i: number) => void;
  onRemove: (i: number) => void;
}> = ({ steps, selected, onSelect, onMove, onCopy, onRemove }) => (
  <ol className="space-y-1.5">
    {steps.map((s, i) => (
      <li key={s.id}>
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelect(i)}
          onKeyDown={(e) => e.key === 'Enter' && onSelect(i)}
          className={cx(
            'group flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm',
            i === selected ? 'border-brand-400 bg-brand-50/70 dark:border-brand-500 dark:bg-slate-800' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/60',
          )}
        >
          <span className="mt-0.5 w-5 shrink-0 text-xs font-semibold text-slate-400 tabular">{i + 1}</span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-500">{STEP_INFO[s.type].label}</div>
            <div className="truncate text-slate-800 dark:text-slate-100">{stepSummary(s) || <span className="text-slate-400">Not filled in yet</span>}</div>
          </div>
          <div className="flex shrink-0 gap-0.5 opacity-60 group-hover:opacity-100" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="rounded p-1 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-700" disabled={i === 0} onClick={() => onMove(i, i - 1)} aria-label="Move up">
              <ArrowUp className="size-3.5" />
            </button>
            <button type="button" className="rounded p-1 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-700" disabled={i === steps.length - 1} onClick={() => onMove(i, i + 1)} aria-label="Move down">
              <ArrowDown className="size-3.5" />
            </button>
            <button type="button" className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-700" onClick={() => onCopy(i)} aria-label="Duplicate">
              <Copy className="size-3.5" />
            </button>
            <button type="button" className="rounded p-1 hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-950/50" onClick={() => onRemove(i)} aria-label="Delete step">
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </div>
      </li>
    ))}
  </ol>
);

export const StepTypeSelect: React.FC<{ track: 'KIDS' | 'STUDENT'; onPick: (t: StepType) => void }> = ({ track, onPick }) => (
  <Select
    value=""
    onChange={(e) => {
      if (e.target.value) onPick(e.target.value as StepType);
    }}
    aria-label="Add a step"
  >
    <option value="">+ Add a step…</option>
    {(Object.keys(STEP_INFO) as StepType[])
      .filter((t) => (track === 'KIDS' ? STEP_INFO[t].kids : STEP_INFO[t].students))
      .map((t) => (
        <option key={t} value={t}>
          {STEP_INFO[t].label}
        </option>
      ))}
  </Select>
);
