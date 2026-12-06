'use client';

import { useMemo, useState } from 'react';
import { useApp } from './app-context';
import { Avatar, Icon } from './ui';

export type Picked = { userIds: string[]; emails: string[] };

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/**
 * Pick friends from your other groups, or type any email.
 * People without an account yet join automatically when they first sign in with that email.
 */
export function PeoplePicker({ value, onChange, exclude = [], excludeEmails = [] }: {
  value: Picked; onChange: (v: Picked) => void; exclude?: string[]; excludeEmails?: string[];
}) {
  const { me, people } = useApp();
  const [email, setEmail] = useState('');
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

  function addEmail() {
    const e = email.trim().toLowerCase();
    if (!e) return;
    if (!isEmail(e)) return setError('That doesn’t look like an email address');
    if (e === me.email.toLowerCase()) return setError('That’s you');
    const known = friends.find((p) => p.email.toLowerCase() === e);
    if (known) {
      if (!value.userIds.includes(known.id)) toggle(known.id);
    } else if ([...people.values()].some((p) => exclude.includes(p.id) && p.email.toLowerCase() === e) || excludeEmails.includes(e)) {
      return setError('They’re already in this group');
    } else if (!value.emails.includes(e)) {
      onChange({ ...value, emails: [...value.emails, e] });
    }
    setEmail('');
    setError('');
  }

  return (
    <div>
      {friends.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {friends.map((p) => {
            const on = value.userIds.includes(p.id);
            return (
              <button key={p.id} type="button" onClick={() => toggle(p.id)} aria-pressed={on}
                className={`h-10 pl-1 pr-3.5 rounded-full flex items-center gap-2 text-[14px] font-medium transition ${on ? 'bg-ink text-white' : 'bg-white'}`}>
                <Avatar p={p} size={32} />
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
            <span key={e} className="h-10 pl-3.5 pr-1.5 rounded-full flex items-center gap-1.5 text-[14px] font-medium bg-ink text-white">
              {e}
              <button type="button" aria-label={`Remove ${e}`} className="h-7 w-7 grid place-items-center rounded-full hover:bg-white/15"
                onClick={() => onChange({ ...value, emails: value.emails.filter((x) => x !== e) })}>
                <Icon name="x" size={14} stroke={2.4} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex gap-2 mt-3">
        <input type="email" inputMode="email" autoComplete="off" placeholder="Add by email" aria-label="Friend’s email"
          className="field bg-white flex-1" value={email}
          onChange={(e) => { setEmail(e.target.value); setError(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addEmail(); } }} />
        <button type="button" className="btn-soft h-12 bg-white" onClick={addEmail} disabled={!email.trim()}>Add</button>
      </div>
      {error
        ? <p role="alert" className="caption text-owe mt-2 px-1">{error}</p>
        : <p className="caption mt-2 px-1">If they don’t have payshare yet, they’ll be in the group the first time they sign in with that email.</p>}
    </div>
  );
}

export const pickedCount = (p: Picked) => p.userIds.length + p.emails.length;
