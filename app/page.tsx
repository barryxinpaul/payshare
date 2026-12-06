'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Logo } from '@/components/ui';

export default function SignInPage() {
  return (
    <Suspense>
      <SignIn />
    </Suspense>
  );
}

function SignIn() {
  const params = useSearchParams();
  const next = params.get('next') ?? '/home';
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState(params.get('error') ? 'That sign-in link didn’t work. Request a new one below.' : '');

  const redirectTo = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function google() {
    setError('');
    const { error } = await supabaseBrowser().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectTo() } });
    if (error) setError(error.message);
  }

  async function magic(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setState('sending');
    const { error } = await supabaseBrowser().auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirectTo() } });
    if (error) { setError(error.message); setState('idle'); } else setState('sent');
  }

  const inviting = next.startsWith('/join/');

  return (
    <main className="min-h-dvh grid lg:grid-cols-2">
      {/* Left: the receipt-stub illustration (desktop) / top band (mobile) */}
      <section className="relative overflow-hidden bg-cover-peach px-6 pt-14 pb-10 lg:p-16 flex flex-col justify-between">
        <Logo />
        <div className="mt-10 lg:mt-0 max-w-md">
          <TileStack />
          <h1 className="mt-10 text-[34px] lg:text-[44px] leading-[1.05] font-bold tracking-tight">
            Dinner’s on everyone.
          </h1>
          <p className="mt-3 text-[17px] text-ink/70 max-w-sm">
            Add what you paid, pick who it was for, and payshare keeps the running tab for your group.
          </p>
        </div>
        <span className="hidden lg:block caption">Made for friends, not for profit.</span>
      </section>

      {/* Right: sign in */}
      <section className="flex items-center justify-center px-6 py-10 lg:p-16 bg-canvas">
        <div className="w-full max-w-sm">
          <h2 className="text-[22px] font-semibold">{inviting ? 'Sign in to join the group' : 'Sign in'}</h2>
          <p className="caption mt-1">New here? Signing in creates your account.</p>

          <button onClick={google} className="btn w-full mt-6 bg-white text-ink shadow-lift hover:bg-white/80 h-12">
            <GoogleG /> Continue with Google
          </button>

          <div className="flex items-center gap-3 my-6 text-sub text-[13px]">
            <span className="h-px flex-1 bg-hair" />or<span className="h-px flex-1 bg-hair" />
          </div>

          {state === 'sent' ? (
            <div className="rounded-2xl bg-white p-5 animate-pop">
              <p className="font-semibold">Check your email</p>
              <p className="caption mt-1">We sent a sign-in link to {email}. Open it on this device.</p>
              <button className="text-[15px] font-medium mt-4" onClick={() => setState('idle')}>Use a different email</button>
            </div>
          ) : (
            <form onSubmit={magic} className="space-y-3">
              <label className="sr-only" htmlFor="email">Email</label>
              <input id="email" type="email" required autoComplete="email" className="field bg-white" placeholder="you@example.com"
                value={email} onChange={(e) => setEmail(e.target.value)} />
              <button className="btn-ink w-full h-12" disabled={state === 'sending'}>
                {state === 'sending' ? 'Sending link…' : 'Email me a sign-in link'}
              </button>
            </form>
          )}
          {error && <p role="alert" className="mt-4 text-[14px] text-owe">{error}</p>}
        </div>
      </section>
    </main>
  );
}

/* Three stacked group tiles: the product, shown instead of described */
function TileStack() {
  const tiles = [
    { c: 'bg-cover-tide', e: '🧊', n: 'Iceland', a: 'you are owed', v: '$184.20', k: 'text-owed', r: 'left-0 top-6 -rotate-6' },
    { c: 'bg-cover-moss', e: '🏠', n: 'Richmond St.', a: 'you owe', v: '$42.50', k: 'text-owe', r: 'left-[150px] top-0 rotate-[4deg]' },
    { c: 'bg-cover-lilac', e: '🍜', n: 'Friday dinners', a: 'settled up', v: '', k: 'text-sub', r: 'left-[64px] top-[128px] -rotate-2' },
  ];
  return (
    <div aria-hidden className="relative h-[290px] w-[340px] max-w-full">
      {tiles.map((t) => (
        <div key={t.n} className={`absolute w-[180px] rounded-tile bg-white p-2.5 shadow-lift ${t.r}`}>
          <div className={`h-20 rounded-[16px] ${t.c} grid place-items-center text-[34px]`}>{t.e}</div>
          <div className="px-1.5 pt-2.5 pb-1">
            <p className="text-[15px] font-semibold">{t.n}</p>
            <p className={`text-[13px] ${t.k}`}>{t.a} <span className="num font-semibold">{t.v}</span></p>
          </div>
        </div>
      ))}
    </div>
  );
}

function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
    </svg>
  );
}
