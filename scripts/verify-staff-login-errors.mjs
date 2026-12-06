// Run: node --experimental-strip-types --test scripts/verify-staff-login-errors.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AuthApiError, AuthRetryableFetchError, AuthUnknownError } from '@supabase/supabase-js';
import { classifyStaffSignInError, StaffAuthError } from '../src/lib/staff-auth-errors.ts';

test('network and Cloudflare failures never report a wrong password', () => {
  for (const status of [0, 500, 502, 503, 504, 525, 526, 530]) {
    const result = classifyStaffSignInError(new AuthRetryableFetchError('upstream diagnostic that must stay private', status));
    assert.ok(result instanceof StaffAuthError);
    assert.equal(result.status, 503);
    assert.equal(result.code, 'auth_unavailable');
    assert.doesNotMatch(result.message, /mật khẩu|upstream diagnostic/);
  }
});
test('confirmed credential rejection is the only wrong-password case', () => {
  const result = classifyStaffSignInError(new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'));
  assert.equal(result.status, 401);
  assert.equal(result.code, 'invalid_credentials');
  assert.match(result.message, /Email hoặc mật khẩu không đúng/);
});
test('rate limits and account conditions remain distinct from credential rejection', () => {
  for (const [error, status, code] of [
    [new AuthApiError('Too many requests', 429, 'over_request_rate_limit'), 429, 'rate_limited'],
    [new AuthApiError('Email not confirmed', 400, 'email_not_confirmed'), 403, 'email_not_confirmed'],
    [new AuthApiError('Banned', 400, 'user_banned'), 403, 'account_disabled'],
  ]) {
    const result = classifyStaffSignInError(error);
    assert.equal(result.status, status);
    assert.equal(result.code, code);
  }
});
test('malformed upstream responses and missing sessions fail closed without claiming bad credentials', () => {
  for (const error of [new AuthUnknownError('Invalid JSON', new SyntaxError('Unexpected HTML')), new TypeError('fetch failed'), null]) {
    const result = classifyStaffSignInError(error);
    assert.equal(result.status, 503);
    assert.equal(result.code, 'auth_unavailable');
  }
});
