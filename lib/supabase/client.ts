import { createBrowserClient } from '@supabase/ssr';

let client: ReturnType<typeof createBrowserClient> | null = null;

export function supabaseBrowser(): ReturnType<typeof createBrowserClient> {
  // Local sample data. `next build` sets NODE_ENV to production, which removes this branch and the module.
  if (process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_FAKE_DATA === '1') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (client ??= require('../dev/fake-supabase').fakeClient())!;
  }
  if (!client) {
    client = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
  }
  return client;
}
