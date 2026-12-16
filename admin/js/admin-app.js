import {
  getSessionUser,
  loginAdmin,
  logoutAdmin,
  updateAdminPassword,
  onAuthStateChange,
  resetAdminPassword,
  getAllShipments,
  createShipment,
  updateShipment,
  deleteShipment,
  getTrackingUpdates,
  addTrackingUpdate,
  deleteTrackingUpdate,
  uploadPodFile,
  getAllInquiries,
  updateInquiryStatus,
  deleteInquiry,
  getPageViews,
  buildTrackingUrl
} from './admin-db.js';
import { escapeHtml, formatDate, formatDateTime } from '../../js/supabase-client.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

let shipments = [];
let inquiries = [];
let pageViews = [];
let pageViewsTotal = 0;
let currentShipment = null;
let pickedStatus = 'Pending';
let dFilter = 'all';
let sFilter = 'all';
let openMsgIndex = 0;
let toastTimer = null;

function showToast(msg) {
  const toast = $('#toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

function copyText(text, doneMsg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(doneMsg), () => fallbackCopy(text, doneMsg));
  } else {
    fallbackCopy(text, doneMsg);
  }
}

function fallbackCopy(text, doneMsg) {
  const t = document.createElement('textarea');
  t.value = text;
  t.style.position = 'fixed';
  t.style.opacity = '0';
  document.body.appendChild(t);
  t.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  t.remove();
  showToast(ok ? doneMsg : text);
}

function nowLocal() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(new Date()).reduce((acc, p) => {
    acc[p.type] = p.value;
    return acc;
  }, {});
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return `${parts.year}-${parts.month}-${parts.day}T${hour}:${parts.minute}`;
}

function statusClass(s) {
  return {
    'In Transit': 'transit',
    'Picked Up': 'transit',
    'Arrived': 'transit',
    'Delivered': 'delivered',
    'Pending': 'pending',
    'Out for Delivery': 'out',
    'Cancelled': 'cancelled'
  }[s] || 'pending';
}

function statusPill(s) {
  return `<span class="status ${statusClass(s)}"><i></i>${escapeHtml(s || 'Pending')}</span>`;
}

function progressForStatus(s) {
  return {
    'Pending': 0,
    'Picked Up': 25,
    'In Transit': 55,
    'Out for Delivery': 82,
    'Arrived': 92,
    'Delivered': 100,
    'Cancelled': 0
  }[s] ?? 0;
}

const PAGES = ['dashboard', 'shipments', 'add', 'details', 'messages', 'traffic', 'more'];

function showPage(name) {
  if (name === 'login') {
    document.body.classList.add('on-login');
    $('#page-login').hidden = false;
    window.scrollTo(0, 0);
    return;
  }
  document.body.classList.remove('on-login');
  $('#page-login').hidden = true;
  PAGES.forEach((p) => {
    const el = $(`#page-${p}`);
    if (el) el.hidden = p !== name;
  });
  const active = name === 'details' ? 'shipments' : name;
  $$('.nav-item[data-go], .bn-item[data-go]').forEach((b) => {
    const on = b.getAttribute('data-go') === active;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
}

async function loadData() {
  const [shipRes, inqRes, pvRes] = await Promise.all([getAllShipments(), getAllInquiries(), getPageViews()]);
  if (shipRes.success) {
    shipments = shipRes.data || [];
  } else {
    showToast(shipRes.error || 'Could not load shipments');
  }
  if (inqRes.success) {
    inquiries = inqRes.data || [];
  }
  if (pvRes.success) {
    pageViews = pvRes.data || [];
    pageViewsTotal = pvRes.totalCount ?? pageViews.length;
  }
  renderDashboard();
  renderShipments();
  renderMessages();
  renderTraffic();
}

function renderTraffic() {
  const istDay = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
  const now = Date.now();
  const todayKey = istDay(new Date(now));
  const cut7 = now - 7 * 86400000;
  const cut30 = now - 30 * 86400000;

  let today = 0;
  let last7 = 0;
  let last30 = 0;
  const pagesMap = new Map();
  const devicesMap = new Map();
  const sourcesMap = new Map();

  for (const v of pageViews) {
    const t = v.created_at ? new Date(v.created_at).getTime() : 0;
    if (t && istDay(new Date(t)) === todayKey) today += 1;
    if (t >= cut7) last7 += 1;
    if (t >= cut30) last30 += 1;

    const p = String(v.page || '/');
    pagesMap.set(p, (pagesMap.get(p) || 0) + 1);
    const dev = String(v.device || 'Desktop');
    devicesMap.set(dev, (devicesMap.get(dev) || 0) + 1);
    const src = String(v.referrer || 'Direct');
    sourcesMap.set(src, (sourcesMap.get(src) || 0) + 1);
  }

  const trToday = $('#trToday');
  const tr7d = $('#tr7d');
  const tr30d = $('#tr30d');
  const trTotal = $('#trTotal');
  if (trToday) trToday.innerHTML = `${today}<span class="dot orange"></span>`;
  if (tr7d) tr7d.textContent = last7;
  if (tr30d) tr30d.textContent = last30;
  if (trTotal) trTotal.textContent = pageViewsTotal || pageViews.length;

  const emptyEl = $('#trafficEmpty');
  const detailsEl = $('#trafficDetails');
  const hasViews = pageViews.length > 0 || pageViewsTotal > 0;
  if (emptyEl) emptyEl.hidden = hasViews;
  if (detailsEl) detailsEl.hidden = !hasViews;
  if (!hasViews) return;

  const renderRows = (targetId, map, limit = 10) => {
    const el = $(targetId);
    if (!el) return;
    const rows = Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, limit);
    el.innerHTML = rows.map(([k, n]) => `<div class="info-row"><span>${escapeHtml(k)}</span><strong>${n}</strong></div>`).join('');
  };
  renderRows('#trPages', pagesMap, 10);
  renderRows('#trDevices', devicesMap, 5);
  renderRows('#trSources', sourcesMap, 10);
}

function renderDashboard() {
  const kpis = $$('#page-dashboard .kpi-num');
  if (kpis.length >= 4) {
    const total = shipments.length;
    const transit = shipments.filter((s) => ['In Transit', 'Picked Up', 'Out for Delivery', 'Arrived'].includes(s.status)).length;
    const delivered = shipments.filter((s) => s.status === 'Delivered').length;
    const pending = shipments.filter((s) => s.status === 'Pending').length;
    kpis[0].textContent = total;
    kpis[1].innerHTML = `${transit}<span class="dot orange"></span>`;
    kpis[2].innerHTML = `${delivered}<span class="dot green"></span>`;
    kpis[3].innerHTML = `${pending}<span class="dot grey"></span>`;
  }

  const q = ($('#searchInput')?.value || '').trim().toLowerCase();
  const filtered = shipments.filter((s) => {
    const st = s.status || 'Pending';
    const matchesFilter =
      dFilter === 'all' ||
      (dFilter === 'transit' && ['In Transit', 'Picked Up', 'Out for Delivery', 'Arrived'].includes(st)) ||
      (dFilter === 'delivered' && st === 'Delivered') ||
      (dFilter === 'pending' && st === 'Pending');
    if (!matchesFilter) return false;
    if (!q) return true;
    const hay = [s.consignment_number, s.invoice_number, s.from_city, s.origin, s.to_city, s.destination, s.current_location, s.consignor, s.consignee, s.phone, st].join(' ').toLowerCase();
    return hay.includes(q);
  });

  const listEl = $('#shipList');
  const recent = filtered.slice(0, 6);
  listEl.innerHTML = recent.map((s) => {
    const fromCity = s.from_city || s.origin || '—';
    const toCity = s.to_city || s.destination || '—';
    const curLoc = s.current_location || fromCity;
    const st = s.status || 'Pending';
    const p = progressForStatus(st);
    const isDone = st === 'Delivered';
    const isWaiting = st === 'Pending' || st === 'Cancelled';
    const trackCls = isDone ? 'track done' : (isWaiting ? 'track waiting' : 'track');
    const nowCls = isDone ? 'route-now done' : (isWaiting ? 'route-now calm' : 'route-now');

    return `<article class="shipment" data-id="${escapeHtml(s.consignment_number)}">
      <div>
        <div class="consignment">${escapeHtml(s.consignment_number)}</div>
        <div class="ship-meta">${s.invoice_number ? 'Invoice ' + escapeHtml(s.invoice_number) + '<br>' : ''}${escapeHtml(formatDate(s.booking_date || s.created_at))}</div>
      </div>
      <div class="ship-route">
        <div class="route-line">
          <span class="route-cities">${escapeHtml(fromCity)} <span class="arrow">&rarr;</span> ${escapeHtml(toCity)}</span>
          <span class="${nowCls}">Current: ${escapeHtml(curLoc)}</span>
        </div>
        <div class="${trackCls}" style="--p:${p}%">
          <div class="track-fill"></div>
          <span class="t-dot start"></span>
          ${!isDone && !isWaiting ? '<span class="t-dot now"></span>' : ''}
          <span class="t-dot end"></span>
        </div>
        <div class="track-labels" style="--p:${p}%">
          <span class="l-start">${escapeHtml(fromCity)}</span>
          ${!isDone && !isWaiting ? `<span class="l-now">${escapeHtml(curLoc)}</span>` : ''}
          <span class="l-end">${escapeHtml(toCity)}</span>
        </div>
      </div>
      <div class="ship-side">
        ${statusPill(st)}
        <div class="actions">
          <button class="action-btn primary" type="button" data-details>Update</button>
          <button class="action-btn" type="button" data-details>Edit</button>
        </div>
      </div>
    </article>`;
  }).join('');

  $('#emptyState')?.classList.toggle('show', recent.length === 0);
}

function renderShipments() {
  const q = ($('#shipSearch')?.value || '').trim().toLowerCase();
  const list = shipments.filter((s) => {
    const st = s.status || 'Pending';
    const hay = [s.consignment_number, s.invoice_number, s.from_city, s.origin, s.to_city, s.destination, s.current_location, s.consignor, s.consignee, s.phone, st].join(' ').toLowerCase();
    return (sFilter === 'all' || st === sFilter) && (!q || hay.includes(q));
  });

  $('#allShipments').innerHTML = list.map((s) => {
    const fromCity = s.from_city || s.origin || '—';
    const toCity = s.to_city || s.destination || '—';
    const cn = escapeHtml(s.consignment_number);
    return `<article class="list-row" data-id="${cn}">
      <div><div class="consignment">${cn}</div><div class="ship-meta">Invoice ${escapeHtml(s.invoice_number || '—')}</div></div>
      <div class="list-route"><div class="route-line"><span class="route-cities">${escapeHtml(fromCity)} <span class="arrow">&rarr;</span> ${escapeHtml(toCity)}</span></div>
      <div class="ship-meta">Current: ${escapeHtml(s.current_location || '—')}</div></div>
      <div class="list-side">${statusPill(s.status)}<span class="list-date">${escapeHtml(formatDate(s.booking_date || s.created_at))}</span></div>
      <div class="row-actions">
        <button class="action-btn" type="button" data-act="copy">Copy Link</button>
        <button class="action-btn" type="button" data-act="view">View</button>
        <button class="action-btn primary" type="button" data-act="edit">Edit</button>
        <button class="action-btn danger" type="button" data-act="delete">Delete Shipment</button>
      </div>
    </article>`;
  }).join('');

  $('#shipEmpty')?.classList.toggle('show', list.length === 0);
}

function setPicked(s) {
  pickedStatus = s;
  $$('#statusPills .status-pill').forEach((p) => {
    p.classList.toggle('active', p.getAttribute('data-value') === s);
  });
}

const TRASH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/><path d="M10 11v5M14 11v5"/></svg>';

function renderTimeline(events) {
  const ul = $('#timeline');
  if (!ul) return;
  if (!events || events.length === 0) {
    ul.innerHTML = '<li><div class="tl-status">No updates yet</div><div class="tl-meta">Add a status update above.</div></li>';
    return;
  }
  ul.innerHTML = [...events].reverse().map((ev) =>
    `<li><div class="tl-head"><div class="tl-status">${escapeHtml(ev.status)}</div><button class="tl-del-btn" type="button" data-del-tl="${escapeHtml(ev.id)}" aria-label="Delete status update">${TRASH_SVG}<span>Delete</span></button></div><div class="tl-meta">${escapeHtml(ev.location || '—')}<br>${escapeHtml(formatDateTime(ev.event_time))}</div>${ev.note ? `<div class="tl-note">${escapeHtml(ev.note)}</div>` : ''}</li>`
  ).join('');
}

function renderDetailsPod(podUrl) {
  const statusEl = $('#d-podStatus');
  const linkEl = $('#d-podLink');
  const removeBtn = $('#removePodBtn');
  const fileEl = $('#d-podFile');
  const nameEl = $('#d-podName');
  if (statusEl) {
    if (podUrl) {
      statusEl.className = 'status delivered';
      statusEl.innerHTML = '<i></i>POD uploaded';
    } else {
      statusEl.className = 'status pending';
      statusEl.innerHTML = '<i></i>POD not uploaded yet';
    }
  }
  if (linkEl) {
    if (podUrl) {
      linkEl.href = podUrl;
      linkEl.hidden = false;
    } else {
      linkEl.removeAttribute('href');
      linkEl.hidden = true;
    }
  }
  if (removeBtn) removeBtn.hidden = !podUrl;
  if (fileEl) fileEl.value = '';
  if (nameEl) nameEl.textContent = 'Photo or PDF';
}

async function openDetails(consignmentNumber) {
  const found = shipments.find((s) => s.consignment_number === consignmentNumber);
  if (!found) return;
  currentShipment = found;

  $('#detailTitle').textContent = found.consignment_number;
  const pill = $('#detailStatus');
  pill.className = `status ${statusClass(found.status)}`;
  pill.innerHTML = `<i></i>${escapeHtml(found.status || 'Pending')}`;

  setPicked(found.status || 'Pending');
  $('#u-location').value = found.current_location || '';
  const dtEl = $('#u-datetime');
  if (dtEl) {
    dtEl.value = nowLocal();
    dtEl.dataset.edited = '0';
  }
  if ($('#u-note')) $('#u-note').value = '';
  renderDetailsPod(found.pod_url);

  $('#d-consignment').value = found.consignment_number || '';
  $('#d-invoice').value = found.invoice_number || '';
  $('#d-from').value = found.from_city || found.origin || '';
  $('#d-to').value = found.to_city || found.destination || '';
  $('#d-booking').value = found.booking_date || '';
  $('#d-expected').value = found.edd || '';
  $('#d-packages').value = found.package_count ?? '';
  $('#d-weight').value = found.chargeable_weight || '';
  $('#d-consignor').value = found.consignor || '';
  $('#d-consignee').value = found.consignee || '';
  $('#d-phone').value = found.phone || '';
  if ($('#d-value')) $('#d-value').value = found.shipment_value || '';

  showPage('details');

  const tlRes = await getTrackingUpdates(found.id);
  renderTimeline(tlRes.success ? tlRes.data : []);
}

function resetAdd() {
  $('#addForm').reset();
  $('#addForm').hidden = false;
  $('#addSuccess').hidden = true;
  $('#consignmentError').hidden = true;
  $('#podName').textContent = 'Photo or PDF';
  $('#f-booking').value = nowLocal().slice(0, 10);
}

function updateUnreadBadges() {
  const n = inquiries.filter((m) => (m.status || 'New') === 'New').length;
  $$('[data-msg-count]').forEach((b) => {
    b.textContent = n;
    b.hidden = n === 0;
  });
}

function renderMessages() {
  updateUnreadBadges();
  const listEl = $('#msgList');
  const detailEl = $('#msgDetail');
  if (!listEl || !detailEl) return;

  if (inquiries.length === 0) {
    listEl.innerHTML = '<div class="empty show"><img class="empty-logo" src="../assets/logo-only.png" alt="">No messages yet</div>';
    detailEl.innerHTML = '<div class="empty show"><img class="empty-logo" src="../assets/logo-only.png" alt="">Select a message to read</div>';
    return;
  }

  if (openMsgIndex >= inquiries.length) openMsgIndex = 0;

  const TRASH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/><path d="M10 11v5M14 11v5"/></svg>';

  listEl.innerHTML = inquiries.map((m, i) => {
    const isNew = (m.status || 'New') === 'New';
    const route = m.origin || m.destination ? `${escapeHtml(m.origin || '—')} &rarr; ${escapeHtml(m.destination || '—')}` : escapeHtml(m.service_mode || m.type || 'Inquiry');
    return `<div class="msg-row-item">
      <button class="msg-row" type="button" data-msg="${i}">
        <span>
          <span class="msg-name">${escapeHtml(m.company || m.name || 'Client')}</span>
          <span class="msg-route" style="display:block">${route}</span>
          <span class="msg-meta" style="display:block">${escapeHtml(m.phone || m.email || '—')} &middot; ${escapeHtml(formatDate(m.created_at))}</span>
        </span>
        <span class="badge ${isNew ? 'new' : 'read'}">${isNew ? 'New' : 'Read'}</span>
      </button>
      <button class="msg-del-btn" type="button" data-del-msg="${escapeHtml(m.id)}" aria-label="Delete message">${TRASH_SVG}<span>Delete</span></button>
    </div>`;
  }).join('');

  const m = inquiries[openMsgIndex];
  const isNew = (m.status || 'New') === 'New';
  const routeText = m.origin || m.destination ? `${escapeHtml(m.origin || '—')} &rarr; ${escapeHtml(m.destination || '—')}` : escapeHtml(m.service_mode || '—');
  const bodyText = m.message || (m.cargo ? `Cargo: ${m.cargo}` : 'No message text.');

  detailEl.innerHTML = `
    <button class="back-btn" type="button" id="msgBack">&larr; Messages</button>
    <div class="ship-title-row">
      <h2>${escapeHtml(m.company || m.name || 'Client')}</h2>
      <span class="badge ${isNew ? 'new' : 'read'}">${isNew ? 'New' : 'Read'}</span>
    </div>
    <div class="info-rows">
      <div class="info-row"><span>Phone</span><strong>${escapeHtml(m.phone || '—')}</strong></div>
      ${m.email ? `<div class="info-row"><span>Email</span><strong>${escapeHtml(m.email)}</strong></div>` : ''}
      <div class="info-row"><span>Route / Service</span><strong>${routeText}</strong></div>
      <div class="info-row"><span>Date</span><strong>${escapeHtml(formatDateTime(m.created_at))}</strong></div>
    </div>
    <p class="msg-text">${escapeHtml(bodyText)}</p>
    <div class="success-actions" style="justify-content:flex-start;margin-top:0">
      ${m.phone ? `<a class="btn orange" href="tel:${escapeHtml(m.phone)}">Call</a>` : ''}
      ${m.email ? `<a class="btn" href="mailto:${escapeHtml(m.email)}">Email</a>` : ''}
      <button class="btn" type="button" id="msgRead">${isNew ? 'Mark Read' : 'Mark Unread'}</button>
      <button class="btn danger" type="button" id="msgDelete">${TRASH_SVG}<span>Delete</span></button>
    </div>
  `;

  $('#msgBack')?.addEventListener('click', () => $('#msgLayout').classList.remove('open'));
  $('#msgRead')?.addEventListener('click', async () => {
    const nextStatus = isNew ? 'Resolved' : 'New';
    const res = await updateInquiryStatus(m.id, nextStatus);
    if (res.success) {
      m.status = nextStatus;
      renderMessages();
      showToast(nextStatus === 'Resolved' ? 'Marked as read' : 'Marked as unread');
    } else {
      showToast(res.error || 'Could not update message');
    }
  });
  $('#msgDelete')?.addEventListener('click', () => openDeleteConfirm({ type: 'inquiry', item: m }));
}

let pendingDelete = null;

function openDeleteConfirm(payload) {
  if (!payload || !payload.item) return;
  pendingDelete = payload;
  const title = $('#confirmTitle');
  const sub = $('#confirmSub');
  if (payload.type === 'shipment') {
    if (title) title.textContent = 'Delete this shipment?';
    if (sub) sub.textContent = `Shipment ${payload.item.consignment_number || ''} will be permanently deleted. This cannot be undone.`;
  } else if (payload.type === 'pod') {
    if (title) title.textContent = 'Remove POD file?';
    if (sub) sub.textContent = `The uploaded POD file for ${payload.item.consignment_number || 'this shipment'} will be deleted.`;
  } else if (payload.type === 'timeline') {
    if (title) title.textContent = 'Delete this status update?';
    if (sub) sub.textContent = 'This timeline entry will be permanently removed.';
  } else {
    if (title) title.textContent = 'Delete this message?';
    if (sub) sub.textContent = `Message from ${payload.item.company || payload.item.name || 'Client'} will be permanently deleted.`;
  }
  const modal = $('#confirmModal');
  if (modal) {
    modal.hidden = false;
    $('#confirmCancelBtn')?.focus();
  }
}

function closeDeleteConfirm() {
  pendingDelete = null;
  const modal = $('#confirmModal');
  if (modal) modal.hidden = true;
}

function bindEvents() {
  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) {
      const target = go.getAttribute('data-go');
      if (target === 'login') {
        logoutAdmin();
        return;
      }
      if (target === 'add') resetAdd();
      showPage(target);
      return;
    }
    if (e.target.closest('[data-website]')) {
      window.location.href = '../index.html';
    }
  });

  $('#searchInput')?.addEventListener('input', renderDashboard);
  $$('#page-dashboard .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      $$('#page-dashboard .chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      dFilter = chip.getAttribute('data-filter');
      renderDashboard();
    });
  });

  $('#shipList')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-details]');
    if (!btn) return;
    const id = btn.closest('.shipment')?.getAttribute('data-id');
    if (id) openDetails(id);
  });

  $('#shipSearch')?.addEventListener('input', renderShipments);
  $$('#shipFilters .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      $$('#shipFilters .chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      sFilter = chip.getAttribute('data-sfilter');
      renderShipments();
    });
  });

  $('#allShipments')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const id = b.closest('.list-row')?.getAttribute('data-id');
    const act = b.getAttribute('data-act');
    if (!id) return;

    if (act === 'copy') {
      copyText(buildTrackingUrl(id), 'Tracking link copied');
    } else if (act === 'view' || act === 'edit') {
      openDetails(id);
    } else if (act === 'delete') {
      const sh = shipments.find((s) => s.consignment_number === id);
      if (sh) openDeleteConfirm({ type: 'shipment', item: sh, fromDetails: false });
    }
  });

  $$('#statusPills .status-pill').forEach((p) => {
    p.addEventListener('click', () => setPicked(p.getAttribute('data-value')));
  });

  let guardResolve = null;
  let isSavingUpdate = false;

  function askStatusGuard({ title, sub, keepLabel, switchLabel }) {
    return new Promise((resolve) => {
      guardResolve = resolve;
      $('#guardTitle').textContent = title;
      $('#guardSub').textContent = sub;
      $('#guardKeepBtn').textContent = keepLabel;
      $('#guardSwitchBtn').textContent = switchLabel;
      $('#guardModal').hidden = false;
      $('#guardSwitchBtn').focus();
    });
  }

  function closeGuard(answer) {
    $('#guardModal').hidden = true;
    const r = guardResolve;
    guardResolve = null;
    if (r) r(answer);
  }

  $('#guardKeepBtn')?.addEventListener('click', () => closeGuard(false));
  $('#guardSwitchBtn')?.addEventListener('click', () => closeGuard(true));
  $('#guardModal')?.addEventListener('click', (e) => {
    if (e.target === $('#guardModal')) closeGuard(null);
  });

  async function commitStatusUpdate(statusToSave, loc, dt) {
    const btn = $('#saveUpdate');
    btn.disabled = true;
    btn.textContent = 'Saving...';
    const res = await addTrackingUpdate(currentShipment.id, {
      status: statusToSave,
      location: loc,
      note: $('#u-note')?.value.trim() || null,
      eventTime: dt
    });
    btn.disabled = false;
    btn.textContent = 'Save Update';

    if (res.success) {
      setPicked(statusToSave);
      if ($('#u-note')) $('#u-note').value = '';
      const dtEl = $('#u-datetime');
      if (dtEl) {
        dtEl.value = nowLocal();
        dtEl.dataset.edited = '0';
      }
      currentShipment.status = statusToSave;
      currentShipment.current_location = loc;
      const pill = $('#detailStatus');
      pill.className = `status ${statusClass(statusToSave)}`;
      pill.innerHTML = `<i></i>${escapeHtml(statusToSave)}`;
      const tlRes = await getTrackingUpdates(currentShipment.id);
      renderTimeline(tlRes.success ? tlRes.data : []);
      renderDashboard();
      renderShipments();
      showToast(res.deduped ? 'Status already up to date' : 'Status update saved');
    } else {
      showToast(res.error || 'Could not save update');
    }
  }

  $('#u-datetime')?.addEventListener('input', function () {
    this.dataset.edited = '1';
  });

  $('#saveUpdate')?.addEventListener('click', async () => {
    if (!currentShipment || isSavingUpdate) return;
    const loc = $('#u-location').value.trim();
    const dtEl = $('#u-datetime');
    if (dtEl && dtEl.dataset.edited !== '1') {
      dtEl.value = nowLocal();
    }
    const dt = dtEl ? dtEl.value : nowLocal();
    if (!loc) {
      showToast('Please enter the current location');
      $('#u-location').focus();
      return;
    }

    isSavingUpdate = true;
    const btn = $('#saveUpdate');
    btn.disabled = true;
    try {
      const norm = (v) => String(v || '').trim().toLowerCase();
      const fromCity = currentShipment.from_city || currentShipment.origin || '';
      const toCity = currentShipment.to_city || currentShipment.destination || '';
      let statusToSave = pickedStatus;

      if (pickedStatus === 'Pending' && fromCity && norm(loc) !== norm(fromCity)) {
        const choice = await askStatusGuard({
          title: 'Change status to In Transit?',
          sub: `Shipment has moved to ${loc}. Change status to In Transit?`,
          keepLabel: 'Keep Pending',
          switchLabel: 'Yes, In Transit'
        });
        if (choice === null) return;
        if (choice === true) statusToSave = 'In Transit';
      } else if (pickedStatus === 'Delivered' && toCity && norm(loc) !== norm(toCity)) {
        const choice = await askStatusGuard({
          title: 'Location differs from destination',
          sub: `Location is ${loc}, while destination is ${toCity}. Change status to Out for Delivery?`,
          keepLabel: 'Keep Delivered',
          switchLabel: 'Yes, Out for Delivery'
        });
        if (choice === null) return;
        if (choice === true) statusToSave = 'Out for Delivery';
      }

      await commitStatusUpdate(statusToSave, loc, dt);
    } finally {
      isSavingUpdate = false;
      btn.disabled = false;
      btn.textContent = 'Save Update';
    }
  });

  $('#saveDetails')?.addEventListener('click', async () => {
    if (!currentShipment) return;
    const cn = $('#d-consignment').value.trim().toUpperCase();
    if (!cn) {
      showToast('Consignment number is required');
      return;
    }
    const updates = {
      consignment_number: cn,
      invoice_number: $('#d-invoice').value.trim() || null,
      from_city: $('#d-from').value.trim() || null,
      origin: $('#d-from').value.trim() || null,
      to_city: $('#d-to').value.trim() || null,
      destination: $('#d-to').value.trim() || null,
      booking_date: $('#d-booking').value || null,
      edd: $('#d-expected').value || null,
      package_count: $('#d-packages').value ? parseInt($('#d-packages').value, 10) : null,
      chargeable_weight: $('#d-weight').value.trim() || null,
      consignor: $('#d-consignor').value.trim() || null,
      consignee: $('#d-consignee').value.trim() || null,
      phone: $('#d-phone').value.trim() || null,
      shipment_value: $('#d-value')?.value.trim() || null
    };

    const btn = $('#saveDetails');
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = 'Saving...';
    const res = await updateShipment(currentShipment.id, updates);
    btn.disabled = false;
    btn.textContent = 'Save Details';

    if (res.success) {
      Object.assign(currentShipment, res.data);
      $('#detailTitle').textContent = currentShipment.consignment_number;
      renderDashboard();
      renderShipments();
      showToast('Details saved');
    } else {
      showToast(res.error || 'Could not save details');
    }
  });

  $('#copyDetail')?.addEventListener('click', () => {
    if (currentShipment) copyText(buildTrackingUrl(currentShipment.consignment_number), 'Tracking link copied');
  });

  $('#printDetailBtn')?.addEventListener('click', () => window.print());

  $('#removePodBtn')?.addEventListener('click', () => {
    if (currentShipment?.pod_url) openDeleteConfirm({ type: 'pod', item: currentShipment });
  });

  $('#timeline')?.addEventListener('click', (e) => {
    const delBtn = e.target.closest('[data-del-tl]');
    if (!delBtn) return;
    const id = delBtn.getAttribute('data-del-tl');
    if (id) openDeleteConfirm({ type: 'timeline', item: { id } });
  });

  $('#deleteDetailBtn')?.addEventListener('click', () => {
    if (currentShipment) openDeleteConfirm({ type: 'shipment', item: currentShipment, fromDetails: true });
  });

  $('#f-pod')?.addEventListener('change', function () {
    $('#podName').textContent = this.files && this.files[0] ? this.files[0].name : 'Photo or PDF';
  });

  $('#d-podFile')?.addEventListener('change', function () {
    $('#d-podName').textContent = this.files && this.files[0] ? this.files[0].name : 'Photo or PDF';
  });

  $('#uploadPodBtn')?.addEventListener('click', async () => {
    if (!currentShipment) return;
    const file = $('#d-podFile')?.files?.[0];
    if (!file) {
      showToast('Please choose a photo or PDF first');
      return;
    }
    const btn = $('#uploadPodBtn');
    btn.disabled = true;
    btn.textContent = 'Uploading...';

    const up = await uploadPodFile(file, currentShipment.consignment_number);
    if (!up.success) {
      btn.disabled = false;
      btn.textContent = 'Upload POD';
      showToast(up.error || 'POD upload failed');
      return;
    }

    const res = await updateShipment(currentShipment.id, { pod_url: up.url });
    btn.disabled = false;
    btn.textContent = 'Upload POD';

    if (!res.success) {
      showToast(res.error || 'POD uploaded, but could not save link');
      return;
    }

    currentShipment.pod_url = res.data?.pod_url || up.url;
    renderDetailsPod(currentShipment.pod_url);
    renderDashboard();
    renderShipments();
    showToast(res.oldPodError ? 'POD uploaded (old file cleanup failed)' : 'POD uploaded');
  });

  $('#addForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = $('#f-consignment').value.trim().toUpperCase();
    if (!id) {
      $('#consignmentError').textContent = 'Consignment number is required';
      $('#consignmentError').hidden = false;
      $('#f-consignment').focus();
      return;
    }
    $('#consignmentError').hidden = true;

    const submitBtn = $('#addForm button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving...';

    let podUrl = null;
    const podFile = $('#f-pod')?.files?.[0];
    if (podFile) {
      const up = await uploadPodFile(podFile, id);
      if (!up.success) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Save Shipment';
        showToast(up.error || 'POD upload failed');
        return;
      }
      podUrl = up.url;
    }

    const fromCity = $('#f-from').value.trim();
    const toCity = $('#f-to').value.trim();
    const res = await createShipment({
      consignment_number: id,
      invoice_number: $('#f-invoice').value.trim(),
      from_city: fromCity,
      origin: fromCity,
      to_city: toCity,
      destination: toCity,
      current_location: fromCity || 'Booking Office',
      status: 'Pending',
      booking_date: $('#f-booking').value || nowLocal().slice(0, 10),
      edd: $('#f-expected').value,
      package_count: $('#f-packages').value,
      chargeable_weight: $('#f-weight').value.trim(),
      consignor: $('#f-consignor').value.trim(),
      consignee: $('#f-consignee').value.trim(),
      phone: $('#f-phone').value.trim(),
      shipment_value: $('#f-value')?.value.trim() || '',
      pod_url: podUrl
    });

    submitBtn.disabled = false;
    submitBtn.textContent = 'Save Shipment';

    if (res.success) {
      await loadData();
      resetAdd();
      showToast('Shipment saved');
      openDetails(res.data.consignment_number);
    } else {
      $('#consignmentError').textContent = res.error || 'Could not save shipment';
      $('#consignmentError').hidden = false;
    }
  });

  $('#copySaved')?.addEventListener('click', () => copyText($('#savedLink').textContent, 'Tracking link copied'));
  $('#addAnother')?.addEventListener('click', resetAdd);

  $('#msgList')?.addEventListener('click', (e) => {
    const delBtn = e.target.closest('[data-del-msg]');
    if (delBtn) {
      const id = delBtn.getAttribute('data-del-msg');
      const target = inquiries.find((item) => String(item.id) === String(id));
      if (target) openDeleteConfirm({ type: 'inquiry', item: target });
      return;
    }
    const b = e.target.closest('[data-msg]');
    if (!b) return;
    openMsgIndex = Number(b.getAttribute('data-msg'));
    renderMessages();
    $('#msgLayout').classList.add('open');
    window.scrollTo(0, 0);
  });

  $('#confirmCancelBtn')?.addEventListener('click', closeDeleteConfirm);
  $('#confirmModal')?.addEventListener('click', (e) => {
    if (e.target === $('#confirmModal')) closeDeleteConfirm();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#confirmModal') && !$('#confirmModal').hidden) closeDeleteConfirm();
  });
  $('#confirmDeleteBtn')?.addEventListener('click', async () => {
    const payload = pendingDelete;
    if (!payload || !payload.item) return;
    const btn = $('#confirmDeleteBtn');
    btn.disabled = true;
    btn.textContent = 'Deleting...';

    if (payload.type === 'shipment') {
      const sh = payload.item;
      const res = await deleteShipment(sh.id);
      btn.disabled = false;
      btn.textContent = 'Delete';

      if (!res.success) {
        showToast(res.error || 'Could not delete shipment');
        return;
      }

      shipments = shipments.filter((s) => s.id !== sh.id);
      if (currentShipment && currentShipment.id === sh.id) currentShipment = null;
      closeDeleteConfirm();
      renderDashboard();
      renderShipments();
      if (payload.fromDetails) showPage('shipments');
      showToast(res.storageError ? `Shipment deleted (POD cleanup failed: ${res.storageError})` : 'Shipment deleted');
      return;
    }

    if (payload.type === 'pod') {
      const sh = payload.item;
      const res = await updateShipment(sh.id, { pod_url: null });
      btn.disabled = false;
      btn.textContent = 'Delete';

      if (!res.success) {
        showToast(res.error || 'Could not remove POD');
        return;
      }

      sh.pod_url = null;
      if (currentShipment && currentShipment.id === sh.id) currentShipment.pod_url = null;
      closeDeleteConfirm();
      renderDetailsPod(null);
      renderDashboard();
      renderShipments();
      showToast(res.oldPodError ? `POD link cleared (storage cleanup failed: ${res.oldPodError})` : 'POD removed');
      return;
    }

    if (payload.type === 'timeline') {
      const originCity = currentShipment ? (currentShipment.from_city || currentShipment.origin || null) : null;
      const res = await deleteTrackingUpdate(payload.item.id, currentShipment?.id, originCity);
      btn.disabled = false;
      btn.textContent = 'Delete';

      if (!res.success) {
        showToast(res.error || 'Could not delete update');
        return;
      }

      closeDeleteConfirm();
      if (currentShipment) {
        if (res.shipment) {
          Object.assign(currentShipment, res.shipment);
          const pill = $('#detailStatus');
          if (pill) {
            pill.className = `status ${statusClass(currentShipment.status)}`;
            pill.innerHTML = `<i></i>${escapeHtml(currentShipment.status || 'Pending')}`;
          }
          setPicked(currentShipment.status || 'Pending');
          if ($('#u-location')) $('#u-location').value = currentShipment.current_location || '';
        }
        const tlRes = await getTrackingUpdates(currentShipment.id);
        renderTimeline(tlRes.success ? tlRes.data : []);
        renderDashboard();
        renderShipments();
      }
      showToast(res.syncError ? `Update deleted (shipment sync failed: ${res.syncError})` : 'Status update deleted');
      return;
    }

    const target = payload.item;
    const res = await deleteInquiry(target.id);
    btn.disabled = false;
    btn.textContent = 'Delete';

    if (!res.success) {
      showToast(res.error || 'Could not delete message');
      return;
    }

    inquiries = inquiries.filter((item) => String(item.id) !== String(target.id));
    if (openMsgIndex >= inquiries.length) openMsgIndex = Math.max(0, inquiries.length - 1);
    $('#msgLayout')?.classList.remove('open');
    closeDeleteConfirm();
    renderMessages();
    showToast('Message deleted');
  });

  $('#loginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#login-email').value.trim();
    const password = $('#login-password').value;
    const errEl = $('#loginError');
    const btn = $('#loginBtn');
    errEl.hidden = true;
    btn.disabled = true;
    btn.textContent = 'Logging in...';

    const res = await loginAdmin(email, password);
    btn.disabled = false;
    btn.textContent = 'Log In';

    if (res.success) {
      await loadData();
      showPage('dashboard');
    } else {
      errEl.textContent = res.error || 'Wrong email or password';
      errEl.hidden = false;
    }
  });

  $('#forgotPasswordBtn')?.addEventListener('click', async () => {
    const email = $('#login-email').value.trim();
    const errEl = $('#loginError');
    const okEl = $('#loginSuccess');
    const btn = $('#forgotPasswordBtn');
    errEl.hidden = true;
    okEl.hidden = true;

    if (!email) {
      errEl.textContent = 'Enter your admin email above first';
      errEl.hidden = false;
      $('#login-email').focus();
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Sending reset link...';
    const res = await resetAdminPassword(email);
    btn.disabled = false;
    btn.textContent = 'Forgot password?';

    if (res.success) {
      okEl.textContent = 'Password reset link sent to your email.';
      okEl.hidden = false;
    } else {
      errEl.textContent = res.error || 'Could not send reset email';
      errEl.hidden = false;
    }
  });

  $('#setPasswordForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = $('#new-password').value;
    const confirm = $('#confirm-password').value;
    const errEl = $('#setPasswordError');
    const btn = $('#setPasswordBtn');
    errEl.hidden = true;

    if (pw.length < 8) {
      errEl.textContent = 'Password must be at least 8 characters';
      errEl.hidden = false;
      return;
    }
    if (pw !== confirm) {
      errEl.textContent = 'Passwords do not match';
      errEl.hidden = false;
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Saving...';
    const res = await updateAdminPassword(pw);
    btn.disabled = false;
    btn.textContent = 'Save Password';

    if (!res.success) {
      errEl.textContent = res.error || 'Could not save password';
      errEl.hidden = false;
      return;
    }

    if (window.location.hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    $('#setPasswordForm').reset();
    showSetPasswordMode(false);
    showToast('Password saved');
    const user = await getSessionUser();
    if (user) {
      await loadData();
      showPage('dashboard');
    } else {
      showPage('login');
    }
  });
}

function showSetPasswordMode(on) {
  const title = $('#loginTitle');
  const loginForm = $('#loginForm');
  const setForm = $('#setPasswordForm');
  if (title) title.textContent = on ? 'Set your password' : 'Admin Login';
  if (loginForm) loginForm.hidden = on;
  if (setForm) setForm.hidden = !on;
}

const initialHashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
const initialHashType = (initialHashParams.get('type') || '').toLowerCase();
const isInviteOrRecoveryLink = initialHashType === 'invite' || initialHashType === 'recovery';

document.addEventListener('DOMContentLoaded', async () => {
  bindEvents();
  resetAdd();
  const gate = $('#authGate');

  onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
      showSetPasswordMode(true);
      showPage('login');
      if (gate) gate.hidden = true;
    }
  });

  try {
    const user = await getSessionUser();
    if (isInviteOrRecoveryLink) {
      if (user) {
        showSetPasswordMode(true);
        showPage('login');
      } else {
        showSetPasswordMode(false);
        const errEl = $('#loginError');
        if (errEl) {
          errEl.textContent = 'This invite or reset link has expired. Please request a new one or log in.';
          errEl.hidden = false;
        }
        showPage('login');
      }
      return;
    }

    if (!user) {
      showSetPasswordMode(false);
      showPage('login');
      return;
    }

    await loadData();
    const params = new URLSearchParams(window.location.search);
    const page = params.get('page');
    const id = params.get('id');
    if (page === 'details' && id) {
      openDetails(id.toUpperCase());
    } else if (page && PAGES.includes(page)) {
      showPage(page);
    } else {
      showPage('dashboard');
    }
  } finally {
    if (gate) gate.hidden = true;
  }
});

$('#refreshTrafficBtn')?.addEventListener('click', async () => {
  const btn = $('#refreshTrafficBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Refreshing...';
  }
  try {
    const res = await getPageViews();
    if (res.success) {
      pageViews = res.data || [];
      pageViewsTotal = res.totalCount ?? pageViews.length;
      renderTraffic();
      showToast('Traffic updated');
    } else {
      showToast(res.error || 'Could not load traffic');
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Refresh';
    }
  }
});
