import { supabase, isSupabaseConfigured } from './supabase-client.js';

try {
  if (supabase && isSupabaseConfigured()) {
    const page = window.location.pathname || '/';
    let referrer = 'Direct';
    if (document.referrer) {
      try {
        const host = new URL(document.referrer).hostname.replace(/^www\./i, '');
        const ownHost = window.location.hostname.replace(/^www\./i, '');
        if (host && host !== ownHost) referrer = host;
      } catch {
        referrer = 'Direct';
      }
    }
    const device = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
      ? 'Mobile'
      : 'Desktop';

    supabase.from('page_views').insert({ page, referrer, device }).then(() => {}, () => {});
  }
} catch {}
