import { initAdminPage } from './app.js';
import { getShipment, getTimelineEntries } from '../firebase/db.js';

initAdminPage('Shipment Details');

document.addEventListener('DOMContentLoaded', async () => {
  const urlParams = new URLSearchParams(window.location.search);
  const trackingNumber = urlParams.get('id');
  
  if (!trackingNumber) {
    alert("No shipment selected");
    window.location.href = 'shipment-list.html';
    return;
  }
  
  document.getElementById('display-tracking').textContent = trackingNumber;
  document.getElementById('edit-link').href = `edit-shipment.html?id=${trackingNumber}`;
  
  // Load shipment data
  const result = await getShipment(trackingNumber);
  
  if (result.success) {
    const s = result.data;
    
    // Status badge
    const statusSpan = document.getElementById('display-status');
    statusSpan.textContent = s.status || 'Pending';
    statusSpan.className = `badge ${getStatusClass(s.status)}`;
    
    // Render details
    const detailsContainer = document.getElementById('details-container');
    detailsContainer.innerHTML = '';
    
    const fieldsToDisplay = [
      { label: 'Origin', value: s.origin },
      { label: 'Destination', value: s.destination },
      { label: 'Consignor', value: s.consignor },
      { label: 'Consignee', value: s.consignee },
      { label: 'CNote Date', value: s.cnoteDate },
      { label: 'Expected Delivery', value: s.edd },
      { label: 'Current Location', value: s.currentLocation },
      { label: 'Chargeable Weight', value: s.chargeableWeight },
      { label: 'Packages', value: s.packageCount },
      { label: 'Invoice No', value: s.invoiceNumber },
      { label: 'POD Remarks', value: s.pod },
      { 
        label: 'Proof of Delivery (POD) Document', 
        value: s.podUrl ? `<a href="${s.podUrl}" target="_blank" style="color:var(--teal); font-weight:700; display:inline-flex; align-items:center; gap:5px;"><i class="fas fa-file-arrow-down"></i> View / Download POD</a>` : 'Not Attached' 
      }
    ];
    
    fieldsToDisplay.forEach(f => {
      const div = document.createElement('div');
      div.className = 'detail-item';
      div.innerHTML = `
        <div class="detail-label">${f.label}</div>
        <div class="detail-value">${f.value || '-'}</div>
      `;
      detailsContainer.appendChild(div);
    });
    
  } else {
    document.getElementById('details-container').innerHTML = `<div class="text-danger">Error: ${result.error}</div>`;
  }
  
  // Load timeline data
  const timelineResult = await getTimelineEntries(trackingNumber);
  const timelineContainer = document.getElementById('timeline-container');
  timelineContainer.innerHTML = '';
  
  if (timelineResult.success && timelineResult.data.length > 0) {
    timelineResult.data.forEach(t => {
      const div = document.createElement('div');
      div.className = 'timeline-event';
      div.innerHTML = `
        <div class="event-title">
          ${t.title} 
          <span class="badge badge-primary" style="font-size: 0.6rem; padding: 2px 5px;">${t.badge || ''}</span>
        </div>
        <div class="event-meta">
          <div><i class="fas fa-map-marker-alt text-danger"></i> ${t.location || ''}</div>
          <div><i class="fas fa-clock text-muted"></i> ${t.time || ''}</div>
        </div>
      `;
      timelineContainer.appendChild(div);
    });
  } else {
    timelineContainer.innerHTML = '<div class="text-muted">No timeline events recorded yet.</div>';
  }
});

const getStatusClass = (status) => {
  status = (status || '').toLowerCase();
  if (status === 'delivered') return 'badge-success';
  if (status === 'in transit') return 'badge-warning';
  if (status === 'cancelled') return 'badge-danger';
  return 'badge-primary';
};
