'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Logo } from '@/components/ui';
import { Penny } from '@/components/penny';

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
    <main className="min-h-dvh flex flex-col px-6 pt-6 pb-10 lg:px-10 lg:pt-8">
      <Logo small />
      <div className="flex-1 grid place-items-center">
        <div className="w-full max-w-[400px] pt-6">
          <Penny mood={state === 'sent' ? 'pleased' : 'staring'} title="Penny, a marmalade cat, lying on a receipt" className="w-[230px] mx-auto relative z-10 -mb-[37px]" />
          <div className="torn px-6 pt-14 pb-9">
            <h1 className="font-display font-bold text-[42px] leading-[1] tracking-tight text-center">
              {inviting ? <>Your friends<br />saved you a seat.</> : <>Penny keeps<br />the tab.</>}
            </h1>
            <p className="mt-4 text-center text-sub text-[17px] leading-snug">
              {inviting ? 'Sign in and you’re in the group.' : 'You add what you paid. She remembers who owes who, to the cent.'}
            </p>

            {state === 'sent' ? (
              <div className="mt-7 text-center">
                <p className="font-semibold text-[17px]">Check your email</p>
                <p className="caption mt-1">There’s a sign-in link waiting at {email}. Open it on this device.</p>
                <button className="h-11 mt-2 text-[15px] font-semibold underline underline-offset-4" onClick={() => setState('idle')}>Use a different email</button>
              </div>
            ) : (
              <>
                <button onClick={google} className="btn-main w-full mt-7 h-[54px] text-[17px]">
                  <span className="bg-white rounded-full p-1.5"><GoogleG /></span> Continue with Google
                </button>
                <form onSubmit={magic} className="mt-3 flex items-center rounded-full border border-hair focus-within:border-ink pl-5 pr-1 h-[54px]">
                  <label className="sr-only" htmlFor="email">Email</label>
                  <input id="email" type="email" required autoComplete="email" className="flex-1 min-w-0 bg-transparent outline-none text-[16px] placeholder:text-sub" placeholder="or your email"
                    value={email} onChange={(e) => setEmail(e.target.value)} />
                  <button className="pill bg-fill" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send link'}</button>
                </form>
              </>
            )}
            {error && <p role="alert" className="mt-4 text-center text-[15px] font-medium text-danger">{error}</p>}
          </div>
          <p className="caption text-center mt-6">Canada got rid of the penny. We kept ours.</p>
        </div>
      </div>
    </main>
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
