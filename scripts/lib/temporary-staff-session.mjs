// Browser UI tests use a genuine, short-lived staff session. Forged JWTs must fail.
// Run tests with: node --env-file=.env.local scripts/<test>.mjs
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';

export async function temporaryStaffSession({ staff = true } = {}) {
  if (process.env.SGM_UI_TEST_ACCESS_TOKEN) return { token: process.env.SGM_UI_TEST_ACCESS_TOKEN, cleanup: async () => {} };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !secret) throw new Error('UI tests require --env-file=.env.local or a temporary SGM_UI_TEST_ACCESS_TOKEN.');
  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = `sgm-ui-qa-${randomBytes(10).toString('hex')}@example.invalid`;
  const password = randomBytes(32).toString('base64url');
  let id;
  const cleanup = async () => {
    if (!id) return;
    const result = await admin.auth.admin.deleteUser(id);
    if (result.error) throw new Error('Could not remove disposable UI test account: ' + result.error.message);
    id = undefined;
  };
  try {
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error) throw created.error;
    id = created.data.user.id;
    if (staff) {
      const result = await admin.from('staff_profiles').insert({ user_id: id, full_name: 'Nhân sự kiểm thử giao diện', role: 'staff', is_active: true });
      if (result.error) throw result.error;
    }
    const signedIn = await client.auth.signInWithPassword({ email, password });
    if (signedIn.error) throw signedIn.error;
    return { token: signedIn.data.session.access_token, refreshToken: signedIn.data.session.refresh_token, userId: id, cleanup };
  } catch (error) { await cleanup(); throw error; }
}
