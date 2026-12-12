import React from 'react';
import { Mic, Volume2 } from 'lucide-react';
import type { Step } from './steps';

/**
 * A rough picture of how a step looks to the learner (the real player is in the apps
 * and websites). Kids steps use the bright Kids mode colours; student steps a calmer card.
 */

const isLink = (s?: string) => !!s && /^https?:\/\//.test(s);
const Pic: React.FC<{ src?: string; size?: number }> = ({ src, size = 64 }) =>
  !src ? null : isLink(src) ? (
    <img src={src} alt="" style={{ maxHeight: size * 1.6, maxWidth: '100%' }} className="rounded-xl object-contain" />
  ) : (
    <span style={{ fontSize: size, lineHeight: 1.1 }}>{src}</span>
  );

/** A raised tile like the Kids mode buttons. */
const Tile: React.FC<{ children: React.ReactNode; good?: boolean; className?: string }> = ({ children, good, className }) => (
  <div
    className={`flex min-h-[64px] min-w-[64px] items-center justify-center gap-2 rounded-2xl px-3 py-2 text-xl font-semibold ${className ?? ''}`}
    style={{ background: good ? '#58CC02' : '#FFFFFF', color: good ? '#fff' : '#2B2350', boxShadow: `0 5px 0 ${good ? '#3F9A00' : '#D9D5E8'}` }}
  >
    {children}
  </div>
);

const Said: React.FC<{ text?: string }> = ({ text }) =>
  text ? (
    <div className="flex items-start gap-2 rounded-2xl bg-white px-3 py-2 text-[15px] text-[#2B2350] shadow-sm">
      <Volume2 className="mt-0.5 size-4 shrink-0 text-[#1CB0F6]" />
      <span>{text}</span>
    </div>
  ) : null;

export const StepPreview: React.FC<{ step?: Step; track: 'KIDS' | 'STUDENT'; showAnswer?: boolean }> = ({ step, track, showAnswer = true }) => {
  const kids = track === 'KIDS';
  return (
    <div
      className="flex min-h-[420px] flex-col gap-4 rounded-2xl p-5"
      style={{ background: kids ? 'linear-gradient(#7FD4FF, #FFF9EC 45%)' : '#F5F7FB', fontFamily: kids ? 'Fredoka, ui-rounded, system-ui, sans-serif' : undefined }}
    >
      {!step ? <p className="m-auto text-sm text-slate-500">Add a step to see it here.</p> : <Body step={step} kids={kids} showAnswer={showAnswer} />}
    </div>
  );
};

const Body: React.FC<{ step: Step; kids: boolean; showAnswer: boolean }> = ({ step, kids, showAnswer }) => {
  switch (step.type) {
    case 'say':
      return (
        <>
          <div className="flex flex-1 flex-col items-center justify-center gap-3">
            {step.show && <div className="text-7xl font-bold text-[#2B2350]">{step.show}</div>}
            <Pic src={step.image} size={80} />
          </div>
          <Said text={step.text} />
        </>
      );
    case 'choose':
      return (
        <>
          <Said text={step.prompt} />
          {(step.show || step.image) && (
            <div className="flex flex-col items-center gap-2">
              {step.show && <div className="text-5xl font-bold text-[#2B2350]">{step.show}</div>}
              <Pic src={step.image} size={56} />
            </div>
          )}
          <div className="mt-auto grid grid-cols-2 gap-4">
            {step.choices.map((c, i) => (
              <Tile key={i} good={showAnswer && i === step.answer}>
                {c.image && <Pic src={c.image} size={36} />}
                {c.label && <span>{c.label}</span>}
                {!c.image && !c.label && c.sound && <Volume2 className="size-6" />}
              </Tile>
            ))}
          </div>
          {step.hint && <p className="text-center text-xs text-slate-500">Hint after a wrong try: “{step.hint}”</p>}
        </>
      );
    case 'match':
      return (
        <>
          <Said text={step.prompt} />
          <div className="mt-auto grid grid-cols-2 gap-x-10 gap-y-4">
            {step.pairs.map((p, i) => (
              <React.Fragment key={i}>
                <Tile>
                  <Pic src={p.left} size={30} />
                </Tile>
                <Tile good={showAnswer}>
                  <Pic src={p.right} size={30} />
                </Tile>
              </React.Fragment>
            ))}
          </div>
          <p className="text-center text-xs text-slate-500">The right column is shuffled for the learner.</p>
        </>
      );
    case 'trace':
      return (
        <>
          <Said text={step.prompt} />
          <div className="m-auto flex size-56 items-center justify-center rounded-3xl bg-white shadow-inner">
            <span className="select-none text-[150px] font-bold leading-none" style={{ color: 'transparent', WebkitTextStroke: '3px #B4AECB' }}>
              {step.letter || '?'}
            </span>
          </div>
        </>
      );
    case 'build': {
      const letters = (step.word + (step.extra ?? '')).split('');
      return (
        <>
          <Said text={step.prompt} />
          <div className="flex justify-center gap-2">
            {step.word.split('').map((ch, i) => (
              <div key={i} className="flex size-14 items-center justify-center rounded-xl border-2 border-dashed border-[#B4AECB] bg-white/70 text-3xl font-bold text-[#2B2350]">
                {showAnswer ? ch : ''}
              </div>
            ))}
          </div>
          <div className="mt-auto flex flex-wrap justify-center gap-3">
            {letters.map((ch, i) => (
              <Tile key={i}>{ch}</Tile>
            ))}
          </div>
          <p className="text-center text-xs text-slate-500">Letters are shuffled for the learner.</p>
        </>
      );
    }
    case 'speak':
      return (
        <>
          <Said text={step.prompt} />
          <div className="flex flex-1 flex-col items-center justify-center gap-3">
            <Pic src={step.image} size={80} />
            <div className="text-4xl font-bold text-[#2B2350]">{step.expect}</div>
          </div>
          <div className="mx-auto flex size-20 items-center justify-center rounded-full text-white" style={{ background: '#FF6B6B', boxShadow: '0 5px 0 #D94848' }}>
            <Mic className="size-9" />
          </div>
        </>
      );
    case 'quiz':
      return (
        <div className={`space-y-3 ${kids ? '' : 'text-slate-800'}`}>
          <p className="text-base font-semibold">{step.question}</p>
          {step.options.map((o, i) => (
            <div key={i} className={`rounded-xl border px-3 py-2 text-sm ${showAnswer && i === step.answer ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
              <span className="mr-2 font-semibold text-slate-400">{String.fromCharCode(65 + i)}</span>
              {o}
            </div>
          ))}
          {showAnswer && step.explain && <p className="rounded-xl bg-blue-50 p-3 text-sm text-slate-700">{step.explain}</p>}
        </div>
      );
    case 'note':
      return (
        <div className="space-y-3 text-slate-800">
          {step.title && <h3 className="text-lg font-semibold">{step.title}</h3>}
          {step.body
            .split(/\n\s*\n/)
            .filter(Boolean)
            .map((para, i) => (
              <p key={i} className="whitespace-pre-line text-sm leading-relaxed">
                {para}
              </p>
            ))}
          {step.image && (
            <div className="flex justify-center">
              <Pic src={step.image} size={64} />
            </div>
          )}
        </div>
      );
    case 'page':
      return (
        <>
          <div className="flex flex-1 items-center justify-center">
            <Pic src={step.image} size={96} />
          </div>
          <p className="rounded-2xl bg-white p-4 text-center text-2xl leading-snug text-[#2B2350] shadow-sm">{step.text}</p>
        </>
      );
  }
};
