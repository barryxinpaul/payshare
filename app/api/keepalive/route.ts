import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Vercel calls this once a day (see vercel.json) so the free Supabase project
// never hits its 7-day inactivity pause.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  const { error } = await supabase.rpc('preview_invite', { code: 'keepalive' });
  return NextResponse.json({ ok: !error, at: new Date().toISOString() });
}
