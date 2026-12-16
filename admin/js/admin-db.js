import { supabase, isSupabaseConfigured } from '../../js/supabase-client.js';

function ensureClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured yet. Add your Project URL and Publishable Key in js/supabase-client.js.');
  }
  return supabase;
}

// ============================================================================
// AUTH (Owner Only)
// ============================================================================

export async function loginAdmin(email, password) {
  try {
    const client = ensureClient();
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password
    });
    if (error) return { success: false, error: error.message };
    return { success: true, user: data.user };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function logoutAdmin() {
  try {
    if (supabase) await supabase.auth.signOut();
  } catch (err) {
    console.error('Logout error:', err);
  }
  window.location.href = 'index.html';
}

export async function getSessionUser() {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.user) return null;
  return data.session.user;
}

export async function updateAdminPassword(newPassword) {
  try {
    const client = ensureClient();
    const { data, error } = await client.auth.updateUser({ password: newPassword });
    if (error) return { success: false, error: error.message };
    return { success: true, user: data?.user || null };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export function onAuthStateChange(cb) {
  if (!supabase?.auth?.onAuthStateChange) return null;
  return supabase.auth.onAuthStateChange(cb);
}

export async function resetAdminPassword(email) {
  try {
    const client = ensureClient();
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ============================================================================
// SHIPMENTS
// ============================================================================

export async function getAllShipments() {
  try {
    const client = ensureClient();
    const { data, error } = await client
      .from('shipments')
      .select('*')
      .order('updated_at', { ascending: false });
    if (error) return { success: false, error: error.message };
    return { success: true, data: data || [] };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function getShipmentByConsignment(consignmentNumber) {
  try {
    const client = ensureClient();
    const normalized = String(consignmentNumber || '').trim().toUpperCase();
    const { data, error } = await client
      .from('shipments')
      .select('*')
      .eq('consignment_number', normalized)
      .maybeSingle();
    if (error) return { success: false, error: error.message };
    if (!data) return { success: false, error: 'Shipment not found.' };
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function createShipment(shipmentInput, initialLocation) {
  try {
    const client = ensureClient();
    const consignment = String(shipmentInput.consignment_number || '').trim().toUpperCase();
    if (!consignment) {
      return { success: false, error: 'Please enter a Consignment Number.' };
    }

    // Duplicate check (prevents silent overwrite)
    const { data: existing, error: checkErr } = await client
      .from('shipments')
      .select('id')
      .eq('consignment_number', consignment)
      .maybeSingle();
    if (checkErr) return { success: false, error: checkErr.message };
    if (existing) {
      return {
        success: false,
        error: `Consignment #${consignment} already exists. Open it from Shipment List to update it.`
      };
    }

    const row = {
      consignment_number: consignment,
      invoice_number: shipmentInput.invoice_number || null,
      status: shipmentInput.status || 'Pending',
      origin: shipmentInput.origin || null,
      destination: shipmentInput.destination || null,
      from_city: shipmentInput.from_city || null,
      to_city: shipmentInput.to_city || null,
      current_location: shipmentInput.current_location || initialLocation || shipmentInput.origin || shipmentInput.from_city || null,
      package_count: shipmentInput.package_count ? parseInt(shipmentInput.package_count, 10) : null,
      chargeable_weight: shipmentInput.chargeable_weight || null,
      edd: shipmentInput.edd || null,
      booking_date: shipmentInput.booking_date || new Date().toISOString().slice(0, 10),
      unloading_date: shipmentInput.unloading_date || null,
      pod_url: shipmentInput.pod_url || null,
      consignor: shipmentInput.consignor || null,
      consignee: shipmentInput.consignee || null,
      phone: shipmentInput.phone || null,
      shipment_value: shipmentInput.shipment_value || null,
      notes: shipmentInput.notes || null
    };

    const { data: inserted, error: insertErr } = await client
      .from('shipments')
      .insert([row])
      .select()
      .single();

    if (insertErr) {
      if (insertErr.code === '23505') {
        return { success: false, error: `Consignment #${consignment} already exists.` };
      }
      return { success: false, error: insertErr.message };
    }

    // Create initial timeline entry
    const startLoc = row.current_location || row.origin || row.from_city || 'Booking Office';
    await client.from('tracking_updates').insert([{
      shipment_id: inserted.id,
      status: row.status,
      location: startLoc,
      note: 'Shipment registered',
      event_time: new Date().toISOString()
    }]);

    return { success: true, data: inserted };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export function extractPodStoragePath(podUrl) {
  if (!podUrl || typeof podUrl !== 'string') return null;
  const match = podUrl.match(/\/storage\/v1\/(?:object|render\/image)\/(?:public|sign|authenticated)\/pods\/([^?#]+)/);
  if (!match || !match[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

async function removePodByUrl(client, podUrl) {
  const path = extractPodStoragePath(podUrl);
  if (!path || !client?.storage) return { removed: false, error: null };
  try {
    const { data, error } = await client.storage.from('pods').remove([path]);
    if (error) {
      console.error('POD storage removal failed:', error.message || error);
      return { removed: false, error: error.message || 'Storage remove failed' };
    }
    if (Array.isArray(data) && data.length === 0) {
      console.error('POD storage removal returned 0 files (check storage.objects SELECT/DELETE RLS policies):', path);
      return { removed: false, error: 'Storage policy blocked file deletion (run Admin read pods SQL)' };
    }
    return { removed: true, error: null };
  } catch (err) {
    console.error('POD storage removal error:', err);
    return { removed: false, error: err.message };
  }
}

export async function updateShipment(shipmentId, updates) {
  try {
    const client = ensureClient();
    let previousPodUrl = null;
    if (updates && Object.prototype.hasOwnProperty.call(updates, 'pod_url')) {
      const { data: existing } = await client
        .from('shipments')
        .select('pod_url')
        .eq('id', shipmentId)
        .maybeSingle();
      previousPodUrl = existing?.pod_url || null;
    }

    const { data, error } = await client
      .from('shipments')
      .update(updates)
      .eq('id', shipmentId)
      .select()
      .single();
    if (error) return { success: false, error: error.message };

    let oldPodError = null;
    if (previousPodUrl && previousPodUrl !== data?.pod_url) {
      const cleanup = await removePodByUrl(client, previousPodUrl);
      oldPodError = cleanup.error;
    }
    return { success: true, data, oldPodError };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function deleteShipment(shipmentId) {
  try {
    const client = ensureClient();
    let storageError = null;
    const { data: row, error: fetchErr } = await client
      .from('shipments')
      .select('pod_url')
      .eq('id', shipmentId)
      .maybeSingle();
    if (fetchErr) {
      console.warn('Could not read pod_url before shipment delete:', fetchErr.message);
    } else if (row?.pod_url) {
      const cleanup = await removePodByUrl(client, row.pod_url);
      storageError = cleanup.error;
    }

    const { error } = await client.from('shipments').delete().eq('id', shipmentId);
    if (error) return { success: false, error: error.message };
    return { success: true, storageError };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ============================================================================
// TRACKING UPDATES (Timeline)
// ============================================================================

export async function getTrackingUpdates(shipmentId) {
  try {
    const client = ensureClient();
    const { data, error } = await client
      .from('tracking_updates')
      .select('*')
      .eq('shipment_id', shipmentId)
      .order('event_time', { ascending: true });
    if (error) return { success: false, error: error.message };
    return { success: true, data: data || [] };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function addTrackingUpdate(shipmentId, { status, location, note, eventTime }) {
  try {
    const client = ensureClient();
    if (!location || !location.trim()) {
      return { success: false, error: 'Please enter the current location.' };
    }
    const cleanStatus = status || 'In Transit';
    const cleanLocation = location.trim();
    const normalizedTime = eventTime
      ? (/[zZ]|[+-]\d{2}:?\d{2}$/.test(eventTime) ? eventTime : `${eventTime}+05:30`)
      : null;
    const targetIso = normalizedTime ? new Date(normalizedTime).toISOString() : new Date().toISOString();

    const { data: latest } = await client
      .from('tracking_updates')
      .select('*')
      .eq('shipment_id', shipmentId)
      .order('event_time', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (
      latest &&
      String(latest.status || '').trim().toLowerCase() === cleanStatus.toLowerCase() &&
      String(latest.location || '').trim().toLowerCase() === cleanLocation.toLowerCase() &&
      Math.abs(new Date(targetIso).getTime() - new Date(latest.event_time).getTime()) < 60000
    ) {
      return { success: true, data: latest, deduped: true };
    }

    const { data, error } = await client
      .from('tracking_updates')
      .insert([{
        shipment_id: shipmentId,
        status: cleanStatus,
        location: cleanLocation,
        note: note ? note.trim() : null,
        event_time: targetIso
      }])
      .select()
      .single();
    if (error) return { success: false, error: error.message };
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function deleteTrackingUpdate(updateId, shipmentId, fallbackOrigin = null) {
  try {
    const client = ensureClient();
    const { error } = await client.from('tracking_updates').delete().eq('id', updateId);
    if (error) return { success: false, error: error.message };

    if (!shipmentId) return { success: true };

    const { data: remaining, error: fetchErr } = await client
      .from('tracking_updates')
      .select('*')
      .eq('shipment_id', shipmentId)
      .order('event_time', { ascending: false })
      .order('created_at', { ascending: false });

    if (fetchErr) {
      return { success: true, syncError: fetchErr.message };
    }

    const newest = remaining && remaining.length > 0 ? remaining[0] : null;
    const nextStatus = newest ? newest.status : 'Pending';
    const nextLocation = newest ? newest.location : (fallbackOrigin || 'Booking Office');

    const { data: updatedShipment, error: updErr } = await client
      .from('shipments')
      .update({ status: nextStatus, current_location: nextLocation })
      .eq('id', shipmentId)
      .select()
      .single();

    return {
      success: true,
      shipment: updatedShipment || { id: shipmentId, status: nextStatus, current_location: nextLocation },
      syncError: updErr ? updErr.message : null
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function getPageViews() {
  try {
    const client = ensureClient();
    const { data, count, error } = await client
      .from('page_views')
      .select('page, referrer, device, created_at', { count: 'exact' })
      .order('created_at', { ascending: false })
      .limit(5000);
    if (error) return { success: false, error: error.message };
    return { success: true, data: data || [], totalCount: count ?? (data ? data.length : 0) };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ============================================================================
// POD STORAGE UPLOAD (Supabase Storage bucket: pods)
// ============================================================================

export async function uploadPodFile(file, consignmentNumber, oldPodUrl = null) {
  try {
    const client = ensureClient();
    if (!file) return { success: false, error: 'No file selected.' };
    const maxBytes = 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      return { success: false, error: 'File is too large (max 10 MB).' };
    }

    const safeName = (file.name || 'pod').replace(/[^a-zA-Z0-9._-]/g, '_');
    const safeConsignment = String(consignmentNumber || 'shipment').replace(/[^a-zA-Z0-9_-]/g, '_');
    const path = `${safeConsignment}/${Date.now()}_${safeName}`;

    const { error: uploadErr } = await client.storage
      .from('pods')
      .upload(path, file, { upsert: false, contentType: file.type || undefined });

    if (uploadErr) return { success: false, error: uploadErr.message };

    const { data } = client.storage.from('pods').getPublicUrl(path);
    let oldPodError = null;
    if (oldPodUrl && oldPodUrl !== data.publicUrl) {
      const cleanup = await removePodByUrl(client, oldPodUrl);
      oldPodError = cleanup.error;
    }
    return { success: true, url: data.publicUrl, oldPodError };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ============================================================================
// INQUIRIES (Messages & B2B Quotes)
// ============================================================================

export async function getAllInquiries() {
  try {
    const client = ensureClient();
    const { data, error } = await client
      .from('inquiries')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) return { success: false, error: error.message };
    return { success: true, data: data || [] };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function updateInquiryStatus(id, status) {
  try {
    const client = ensureClient();
    const { error } = await client.from('inquiries').update({ status }).eq('id', id);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function deleteInquiry(id) {
  try {
    const client = ensureClient();
    const { error } = await client.from('inquiries').delete().eq('id', id);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ============================================================================
// HELPERS
// ============================================================================

export function buildTrackingUrl(consignmentNumber) {
  const origin = window.location.origin && window.location.origin !== 'null'
    ? window.location.origin
    : 'https://www.madneshwarlogistic.com';
  return `${origin}/tracking-result.html?id=${encodeURIComponent(consignmentNumber)}&type=consignment`;
}
