import { supabase, isSupabaseConfigured, formatDate, formatDateTime } from './supabase-client.js';

const el = (id) => document.getElementById(id);

function div(cls, text) {
  const n = document.createElement('div');
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function formatPlace(val) {
  const s = String(val || '').trim();
  if (!s || s === '—') return '—';
  return s.toLowerCase().replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function formatWeight(val) {
  if (val === null || val === undefined) return '—';
  const s = String(val).trim();
  if (!s) return '—';
  return /[a-z]/i.test(s) ? s : `${s} kg`;
}

const PROGRESS_MAP = {
  pending: { progress: 0, truckAnchor: 0.14, delivered: false, static: true },
  'picked up': { progress: 0.16, truckAnchor: 0.72, delivered: false },
  'in transit': { progress: 0.55, truckAnchor: 0.76, delivered: false },
  'out for delivery': { progress: 0.85, truckAnchor: 0.80, delivered: false },
  arrived: { progress: 1.0, truckAnchor: 0.86, delivered: false, arrived: true },
  delivered: { progress: 1.0, truckAnchor: 0.86, delivered: true },
  cancelled: { progress: 0, truckAnchor: 0.14, delivered: false, static: true, noIdle: true, cancelled: true }
};

let currentShipment = null;

function hidePodPopup() {
  const modal = el('podModal');
  if (modal) modal.hidden = true;
}

function showPodPopup() {
  const modal = el('podModal');
  if (modal) {
    modal.hidden = false;
    el('podModalClose')?.focus();
  }
}

// ============================================================================
// TRUCK MOTION (Exact locked design: compositor-only transforms + IntersectionObserver)
// ============================================================================

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let driveState = null;
let drivePending = false;
let driveObserver = null;

function easeDrive(t) {
  return Math.sin(Math.pow(t, 1.12) * Math.PI / 2);
}

function phaseBump(t, from, to) {
  if (t <= from || t >= to) return 0;
  return Math.sin(Math.PI * (t - from) / (to - from));
}

function getMotionConfig(status) {
  return PROGRESS_MAP[(status || 'pending').toLowerCase()] || PROGRESS_MAP.pending;
}

function driveGeometry(cfg) {
  const routeTrack = document.querySelector('.track');
  const truckWrap = document.querySelector('.truck-wrap');
  truckWrap.style.left = '0px';
  const trackRect = routeTrack.getBoundingClientRect();
  const panelRect = routeTrack.closest('.result-panel').getBoundingClientRect();
  const trackW = routeTrack.clientWidth;
  const truckW = truckWrap.offsetWidth;
  return {
    startX: panelRect.left + 10 - trackRect.left,
    targetX: cfg.progress * trackW - cfg.truckAnchor * truckW,
    progress: cfg.progress
  };
}

function applyDriveFrame(geom, t) {
  const truckWrap = document.querySelector('.truck-wrap');
  const trackFill = document.querySelector('.track-fill');
  const truckImg = document.querySelector('.route-truck');
  const truckShadow = document.querySelector('.truck-shadow');
  const roadClip = document.querySelector('.road-clip');
  const roadDashes = document.querySelector('.road-dashes');

  const eased = t >= 1 ? 1 : easeDrive(t);
  const x = geom.startX + (geom.targetX - geom.startX) * eased;
  truckWrap.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
  trackFill.style.transform = `scaleX(${(geom.progress * eased).toFixed(4)})`;

  if (t >= 1) {
    truckImg.style.transform = '';
    truckShadow.style.transform = '';
    truckShadow.style.opacity = '';
    roadClip.style.opacity = '0';
    return;
  }

  const speed = Math.sin(Math.PI * Math.pow(t, 0.85));
  const lean = -0.7 * phaseBump(t, 0, 0.26) + 0.9 * phaseBump(t, 0.55, 1);
  truckImg.style.transform = `translateY(${(-1.4 * speed).toFixed(2)}px) rotate(${lean.toFixed(3)}deg)`;
  truckShadow.style.transform = `scaleX(${(1 + 0.07 * speed).toFixed(3)}) scaleY(${(1 - 0.1 * speed).toFixed(3)})`;
  truckShadow.style.opacity = (0.92 - 0.2 * speed).toFixed(3);
  roadClip.style.opacity = (0.75 * speed).toFixed(3);
  const travelled = (geom.targetX - geom.startX) * eased;
  roadDashes.style.transform = `translate3d(${(-((travelled * 0.5) % 26)).toFixed(2)}px,0,0)`;
}

function cancelDrive() {
  if (!driveState) return;
  cancelAnimationFrame(driveState.raf);
  driveState = null;
}

function placeTruck(cfg) {
  const truckWrap = document.querySelector('.truck-wrap');
  cancelDrive();
  applyDriveFrame(driveGeometry(cfg), 1);
  truckWrap.classList.toggle('is-idle', !reducedMotion.matches && !cfg.noIdle);
}

function playDrive(cfg) {
  const truckWrap = document.querySelector('.truck-wrap');
  const arrivalRing = document.querySelector('.arrival-ring');
  drivePending = false;
  cancelDrive();
  truckWrap.classList.remove('is-idle');
  arrivalRing.classList.remove('pulse');

  if (reducedMotion.matches) {
    placeTruck(cfg);
    return;
  }

  const state = {
    cfg,
    geom: driveGeometry(cfg),
    duration: cfg.delivered ? 2050 : 1800,
    startTime: performance.now() + 70,
    raf: 0
  };
  driveState = state;
  applyDriveFrame(state.geom, 0);

  function frame(now) {
    if (driveState !== state) return;
    const t = Math.min(1, Math.max(0, (now - state.startTime) / state.duration));
    applyDriveFrame(state.geom, t);
    if (t < 1) {
      state.raf = requestAnimationFrame(frame);
      return;
    }
    driveState = null;
    truckWrap.classList.add('is-idle');
    void arrivalRing.offsetWidth;
    arrivalRing.classList.add('pulse');
  }
  state.raf = requestAnimationFrame(frame);
}

function initDriveOnView(cfg) {
  const routeSection = document.querySelector('.route');
  const truckWrap = document.querySelector('.truck-wrap');
  const arrivalRing = document.querySelector('.arrival-ring');

  cancelDrive();
  truckWrap.classList.remove('is-idle');
  arrivalRing.classList.remove('pulse');

  if (cfg.static || reducedMotion.matches) {
    drivePending = false;
    placeTruck(cfg);
    return;
  }

  drivePending = true;
  applyDriveFrame(driveGeometry(cfg), 0);

  if ('IntersectionObserver' in window) {
    if (driveObserver) driveObserver.disconnect();
    driveObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (drivePending && entry.isIntersecting && entry.intersectionRatio >= 0.4) {
          driveObserver.unobserve(routeSection);
          playDrive(cfg);
        }
      });
    }, { threshold: [0, 0.4, 0.75] });
    driveObserver.observe(routeSection);
  } else {
    playDrive(cfg);
  }

  window.addEventListener('resize', () => {
    if (!drivePending) placeTruck(cfg);
  });
}

// ============================================================================
// RENDERING & DATA FETCH (RPC ONLY)
// ============================================================================

function renderResult(data) {
  currentShipment = data;
  const result = el('result');
  const baseCfg = getMotionConfig(data.status);

  const fromCity = formatPlace(data.from_city || data.origin || '—');
  const toCity = formatPlace(data.to_city || data.destination || '—');
  const curLoc = formatPlace(data.current_location || fromCity);
  const norm = (v) => String(v || '').trim().toLowerCase();
  const matchesDest = norm(curLoc) !== '—' && norm(curLoc) === norm(toCity);
  const cfg = baseCfg.arrived && !matchesDest
    ? { ...baseCfg, progress: 0.88, truckAnchor: 0.80, arrivedAtDest: false }
    : { ...baseCfg, arrivedAtDest: !!baseCfg.arrived && matchesDest };
  const matchesEndpoint = norm(curLoc) === norm(fromCity) || norm(curLoc) === norm(toCity) || cfg.delivered;
  const hideNowDot = cfg.progress === 0 || matchesEndpoint;

  result.classList.toggle('is-arrived', !!cfg.arrivedAtDest);
  result.classList.toggle('is-delivered', cfg.delivered);
  result.classList.toggle('is-cancelled', !!cfg.cancelled);
  el('rStatus').textContent = data.status || 'Pending';
  el('rFrom').textContent = fromCity;
  el('rTo').textContent = toCity;
  el('lStart').textContent = fromCity;
  el('lNow').textContent = curLoc;
  el('lEnd').textContent = toCity;

  // Position dot & label for current progress; always show current-location label when distinct from endpoints
  const dotNow = document.querySelector('.t-dot.now');
  const lblNow = document.querySelector('.track-labels .l-now');
  const ring = document.querySelector('.arrival-ring');
  const pctNum = Math.round(cfg.progress * 100);
  const pct = `${pctNum}%`;
  const labelPct = `${Math.min(80, Math.max(26, pctNum))}%`;
  if (dotNow) {
    dotNow.style.left = pct;
    dotNow.style.display = hideNowDot ? 'none' : '';
  }
  if (lblNow) {
    lblNow.style.left = labelPct;
    lblNow.style.display = matchesEndpoint ? 'none' : '';
  }
  if (ring) {
    ring.style.left = pct;
    ring.style.display = (cfg.delivered || cfg.static) ? 'none' : '';
  }

  // Details grid: Consignment + Invoice + safe fields only (no Last Updated, no private fields)
  const details = el('rDetails');
  details.textContent = '';
  const pairs = [
    ['Consignment Number', data.consignment_number || '—'],
    ['Invoice Number', data.invoice_number || '—'],
    ['Current Location', curLoc],
    ['Expected Delivery', data.edd ? formatDate(data.edd) : '—'],
    ['Packages', data.package_count != null ? String(data.package_count) : '—'],
    ['Weight', formatWeight(data.chargeable_weight)]
  ];
  pairs.forEach(([label, value]) => {
    const cell = div('');
    cell.appendChild(div('detail-label', label));
    cell.appendChild(div('detail-value', value));
    details.appendChild(cell);
  });

  // Timeline: newest first, dedupe identical consecutive updates (same status+location+minute)
  const timeline = el('rTimeline');
  timeline.textContent = '';
  const rawUpdates = Array.isArray(data.updates) ? [...data.updates].reverse() : [];
  const updates = [];
  for (const u of rawUpdates) {
    const prev = updates[updates.length - 1];
    const sameMin = prev && formatDateTime(prev.event_time) === formatDateTime(u.event_time);
    const sameSt = prev && String(prev.status || '').trim().toLowerCase() === String(u.status || '').trim().toLowerCase();
    const sameLoc = prev && formatPlace(prev.location) === formatPlace(u.location);
    if (prev && sameMin && sameSt && sameLoc) continue;
    updates.push(u);
  }
  if (updates.length === 0) {
    const li = document.createElement('li');
    li.className = 'latest';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.setAttribute('aria-hidden', 'true');
    const head = div('tl-row');
    const st = document.createElement('span');
    st.className = 'tl-status';
    st.textContent = data.status || 'Pending';
    head.appendChild(st);
    li.appendChild(dot);
    li.appendChild(head);
    li.appendChild(div('tl-where', curLoc));
    timeline.appendChild(li);
  } else {
    updates.forEach((u, i) => {
      const li = document.createElement('li');
      if (i === 0) li.className = 'latest';
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.setAttribute('aria-hidden', 'true');
      const head = div('tl-row');
      const st = document.createElement('span');
      st.className = 'tl-status';
      st.textContent = u.status || 'Update';
      const when = document.createElement('span');
      when.className = 'tl-when';
      when.textContent = formatDateTime(u.event_time);
      head.appendChild(st);
      head.appendChild(when);
      li.appendChild(dot);
      li.appendChild(head);
      li.appendChild(div('tl-where', formatPlace(u.location || '—')));
      timeline.appendChild(li);
    });
  }

  hidePodPopup();
  el('loadingState').hidden = true;
  el('errorState').hidden = true;
  result.hidden = false;

  requestAnimationFrame(() => initDriveOnView(cfg));
}

document.addEventListener('DOMContentLoaded', async () => {
  const podBtn = el('podButton');
  if (podBtn) {
    podBtn.addEventListener('click', () => {
      const url = currentShipment && typeof currentShipment.pod_url === 'string' && currentShipment.pod_url.startsWith('http')
        ? currentShipment.pod_url
        : null;
      if (url) {
        hidePodPopup();
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.download = `${currentShipment.consignment_number || 'POD'}-POD`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        showPodPopup();
      }
    });
  }

  el('podModalClose')?.addEventListener('click', hidePodPopup);
  el('podModal')?.addEventListener('click', (e) => {
    if (e.target === el('podModal')) hidePodPopup();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && el('podModal') && !el('podModal').hidden) hidePodPopup();
  });

  const showError = (msg) => {
    el('loadingState').hidden = true;
    el('result').hidden = true;
    el('errorMessage').textContent = msg;
    el('errorState').hidden = false;
  };

  const params = new URLSearchParams(window.location.search);
  const query = (params.get('id') || '').trim();
  const type = (params.get('type') || 'consignment').toLowerCase() === 'invoice' ? 'invoice' : 'consignment';

  if (!query) {
    showError('No consignment or invoice number provided.');
    return;
  }

  if (!supabase && !isSupabaseConfigured()) {
    showError('Tracking service is not configured yet.');
    return;
  }

  try {
    const { data, error } = await supabase.rpc('track_shipment_public', {
      p_query: query,
      p_type: type
    });

    if (error) {
      console.error('Tracking RPC error:', error);
      showError('Unable to check shipment status right now. Please try again.');
      return;
    }

    if (!data) {
      const label = type === 'invoice' ? 'Invoice Number' : 'Consignment Number';
      showError(`No shipment found for ${label} "${query}".`);
      return;
    }

    renderResult(data);
  } catch (err) {
    console.error('Tracking error:', err);
    showError('Unable to check shipment status right now. Please try again.');
  }
});
