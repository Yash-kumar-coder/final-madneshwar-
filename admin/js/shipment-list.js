import { initAdminPage, showLoader, hideLoader } from './app.js';
import { getAllShipments, deleteShipmentData } from '../firebase/db.js';

initAdminPage('Shipment List');

let allShipments = [];
let filteredShipments = [];
let currentPage = 1;
const itemsPerPage = 10;

document.addEventListener('DOMContentLoaded', async () => {
  const tbody = document.getElementById('shipment-table-body');
  const searchInput = document.getElementById('search-input');
  
  // Load data
  const result = await getAllShipments();
  if (result.success) {
    allShipments = result.data;
    filteredShipments = [...allShipments];
    renderTable();
  } else {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-danger">Error loading shipments.</td></tr>';
  }

  // Search logic
  searchInput.addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    filteredShipments = allShipments.filter(s => 
      (s.trackingNumber && s.trackingNumber.toLowerCase().includes(term)) ||
      (s.origin && s.origin.toLowerCase().includes(term)) ||
      (s.destination && s.destination.toLowerCase().includes(term))
    );
    currentPage = 1;
    renderTable();
  });

  // Pagination logic
  document.getElementById('prev-page').addEventListener('click', () => {
    if (currentPage > 1) {
      currentPage--;
      renderTable();
    }
  });

  document.getElementById('next-page').addEventListener('click', () => {
    const totalPages = Math.ceil(filteredShipments.length / itemsPerPage);
    if (currentPage < totalPages) {
      currentPage++;
      renderTable();
    }
  });
});

const renderTable = () => {
  const tbody = document.getElementById('shipment-table-body');
  tbody.innerHTML = '';

  const totalPages = Math.ceil(filteredShipments.length / itemsPerPage) || 1;
  document.getElementById('page-info').textContent = `Page ${currentPage} of ${totalPages}`;
  
  document.getElementById('prev-page').disabled = currentPage === 1;
  document.getElementById('next-page').disabled = currentPage === totalPages;

  if (filteredShipments.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center">No shipments found.</td></tr>';
    return;
  }

  const startIdx = (currentPage - 1) * itemsPerPage;
  const pageData = filteredShipments.slice(startIdx, startIdx + itemsPerPage);

  pageData.forEach(s => {
    const tr = document.createElement('tr');
    const date = s.createdAt ? new Date(s.createdAt.seconds * 1000).toLocaleDateString() : s.cnoteDate || '-';
    
    tr.innerHTML = `
      <td><strong>${s.trackingNumber}</strong></td>
      <td>${s.origin || '-'}</td>
      <td>${s.destination || '-'}</td>
      <td>${date}</td>
      <td><span class="badge ${getStatusClass(s.status)}">${s.status || 'Pending'}</span></td>
      <td>
        <a href="shipment-details.html?id=${s.trackingNumber}" class="action-btn" title="View Details"><i class="fas fa-eye"></i></a>
        <a href="edit-shipment.html?id=${s.trackingNumber}" class="action-btn" title="Edit"><i class="fas fa-edit"></i></a>
        <button class="action-btn delete" data-id="${s.trackingNumber}" title="Delete"><i class="fas fa-trash"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  // Attach delete handlers
  document.querySelectorAll('.action-btn.delete').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const trackingNumber = e.currentTarget.getAttribute('data-id');
      if (confirm(`Are you sure you want to delete shipment ${trackingNumber}?`)) {
        showLoader();
        const res = await deleteShipmentData(trackingNumber);
        if (res.success) {
          allShipments = allShipments.filter(s => s.trackingNumber !== trackingNumber);
          filteredShipments = filteredShipments.filter(s => s.trackingNumber !== trackingNumber);
          renderTable();
        } else {
          alert('Failed to delete shipment');
        }
        hideLoader();
      }
    });
  });
};

const getStatusClass = (status) => {
  status = (status || '').toLowerCase();
  if (status === 'delivered') return 'badge-success';
  if (status === 'in transit') return 'badge-warning';
  if (status === 'cancelled') return 'badge-danger';
  return 'badge-primary';
};
