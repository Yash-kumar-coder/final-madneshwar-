// Shared Supabase client + helpers for public & admin pages.
// Replace SUPABASE_URL and SUPABASE_ANON_KEY with your new Mumbai project's
// Project URL and Publishable (anon) key from Supabase Dashboard -> Settings -> API.
// NEVER put the service_role key in frontend code.

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export const SUPABASE_URL = 'https://cgmhibhkfdiunjixdmwy.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_DqwG8PxBO1WXVNKZmWOpnQ_gGpAEBt7';

export function isSupabaseConfigured() {
  return (
    SUPABASE_URL.startsWith('https://') &&
    !SUPABASE_URL.includes('YOUR_PROJECT_REF') &&
    !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_') &&
    SUPABASE_ANON_KEY.length > 20
  );
}

// Allow local test harness injection via window.__MOCK_SUPABASE__ when testing without live keys
export const supabase =
  (typeof window !== 'undefined' && window.__MOCK_SUPABASE__) ||
  (isSupabaseConfigured() ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null);

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDateTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

export function formatDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}
