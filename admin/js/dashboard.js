import { initAdminPage } from './app.js';
import { getAllShipments } from '../firebase/db.js';

initAdminPage('Dashboard');

document.addEventListener('DOMContentLoaded', async () => {
  const result = await getAllShipments();
  
  if (result.success) {
    const shipments = result.data;
    
    // Calculate stats
    const total = shipments.length;
    let delivered = 0;
    let inTransit = 0;
    let pending = 0;
    
    shipments.forEach(s => {
      const status = (s.status || '').toLowerCase();
      if (status === 'delivered') delivered++;
      else if (status === 'in transit') inTransit++;
      else pending++;
    });
    
    // Update DOM
    document.getElementById('stat-total').textContent = total;
    document.getElementById('stat-delivered').textContent = delivered;
    document.getElementById('stat-transit').textContent = inTransit;
    document.getElementById('stat-pending').textContent = pending;
    
    // Render recent shipments (max 5)
    const tbody = document.getElementById('recent-shipments-body');
    tbody.innerHTML = '';
    
    if (shipments.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center">No shipments found</td></tr>';
      return;
    }
    
    const recent = shipments.slice(0, 5);
    recent.forEach(s => {
      const date = s.createdAt ? new Date(s.createdAt.seconds * 1000).toLocaleDateString() : s.cnoteDate || 'N/A';
      const statusClass = getStatusClass(s.status);
      
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${s.trackingNumber}</strong></td>
        <td>${s.origin || '-'}</td>
        <td>${s.destination || '-'}</td>
        <td><span class="badge ${statusClass}">${s.status || 'Pending'}</span></td>
        <td>${date}</td>
      `;
      tbody.appendChild(tr);
    });
  } else {
    document.getElementById('recent-shipments-body').innerHTML = `<tr><td colspan="5" class="text-center text-danger">Error loading data</td></tr>`;
  }
});

const getStatusClass = (status) => {
  status = (status || '').toLowerCase();
  if (status === 'delivered') return 'badge-success';
  if (status === 'in transit') return 'badge-warning';
  if (status === 'cancelled') return 'badge-danger';
  return 'badge-primary';
};
