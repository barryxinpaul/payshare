'use client';

import { useMemo, useState } from 'react';
import { useApp } from './app-context';
import { Avatar, Icon } from './ui';

/** `draft` is an email still sitting in the box. It counts, so nobody is dropped for want of a tap on Add. */
export type Picked = { userIds: string[]; emails: string[]; draft?: string };
export const NOBODY: Picked = { userIds: [], emails: [] };

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/**
 * Pick friends from your other groups, or type any email.
 * People without an account yet join automatically when they first sign in with that email.
 */
export function PeoplePicker({ value, onChange, exclude = [], excludeEmails = [] }: {
  value: Picked; onChange: (v: Picked) => void; exclude?: string[]; excludeEmails?: string[];
}) {
  const { me, people } = useApp();
  const [error, setError] = useState('');

  const friends = useMemo(
    () => [...people.values()]
      .filter((p) => p.id !== me.id && !exclude.includes(p.id))
      .sort((a, b) => a.full_name.localeCompare(b.full_name)),
    [people, me.id, exclude],
  );

  const toggle = (id: string) => onChange({
    ...value,
    userIds: value.userIds.includes(id) ? value.userIds.filter((x) => x !== id) : [...value.userIds, id],
  });

  /** Turns typed or pasted emails into people. The last one can stay in the box while it's being typed. */
  function commit(raw: string, all: boolean) {
    const parts = raw.split(/[\s,;]+/);
    const rest = all ? '' : parts.pop() ?? '';
    const next = { userIds: [...value.userIds], emails: [...value.emails], draft: rest };
    const wrong: string[] = [];
    let note = '';
    for (const part of parts) {
      const e = part.trim().toLowerCase();
      if (!e) continue;
      const known = friends.find((p) => p.email.toLowerCase() === e);
      if (!isEmail(e)) wrong.push(part);
      else if (e === me.email.toLowerCase()) note = 'You’re already in, that’s you.';
      else if ([...people.values()].some((p) => exclude.includes(p.id) && p.email.toLowerCase() === e) || excludeEmails.includes(e)) note = `${e} is already in this group.`;
      else if (known) { if (!next.userIds.includes(known.id)) next.userIds.push(known.id); }
      else if (!next.emails.includes(e)) next.emails.push(e);
    }
    setError(wrong.length ? `“${wrong[0]}” doesn’t look like an email address.` : note);
    if (wrong.length) next.draft = [...wrong, rest].filter(Boolean).join(' ');
    onChange(next);
  }

  return (
    <div>
      {friends.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {friends.map((p) => {
            const on = value.userIds.includes(p.id);
            return (
              <button key={p.id} type="button" onClick={() => toggle(p.id)} aria-pressed={on}
                className={`h-11 pl-1 pr-3.5 rounded-full flex items-center gap-2 text-[14px] font-medium transition ${on ? 'bg-ink text-white' : 'bg-white'}`}>
                <Avatar p={p} size={34} />
                {p.full_name.split(' ')[0]}
                {on && <Icon name="check" size={16} stroke={2.6} />}
              </button>
            );
          })}
        </div>
      )}

      {value.emails.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-2">
          {value.emails.map((e) => (
            <span key={e} className="h-11 pl-4 pr-0.5 rounded-full flex items-center gap-1.5 text-[14px] font-medium bg-ink text-white">
              {e}
              <button type="button" aria-label={`Remove ${e}`} className="h-10 w-10 grid place-items-center rounded-full hover:bg-white/15"
                onClick={() => onChange({ ...value, emails: value.emails.filter((x) => x !== e) })}>
                <Icon name="x" size={14} stroke={2.4} />
              </button>
            </span>
          ))}
        </div>
      )}

      <input type="text" inputMode="email" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
        placeholder={friends.length ? 'Or type emails' : 'Their emails, spaces between'} aria-label="Friends’ emails"
        className={`field ${friends.length || value.emails.length ? 'mt-3' : ''}`} value={value.draft ?? ''}
        onChange={(e) => (/[\s,;]/.test(e.target.value) ? commit(e.target.value, false) : (setError(''), onChange({ ...value, draft: e.target.value })))}
        onKeyDown={(e) => { if (e.key === 'Enter' && value.draft) { e.preventDefault(); commit(value.draft, true); } }}
        onBlur={() => value.draft && isEmail(value.draft) && commit(value.draft, true)} />
      {error
        ? <p role="alert" className="text-[14px] font-medium text-danger mt-2 px-1">{error}</p>
        : <p className="caption mt-2 px-1">New to payshare? They’re in the moment they sign in with that email.</p>}
    </div>
  );
}

const draftEmail = (p: Picked) => (p.draft && isEmail(p.draft) && !p.emails.includes(p.draft.trim().toLowerCase()) ? [p.draft.trim().toLowerCase()] : []);
export const finalPick = (p: Picked) => ({ userIds: p.userIds, emails: [...p.emails, ...draftEmail(p)] });
export const pickedCount = (p: Picked) => p.userIds.length + p.emails.length + draftEmail(p).length;
