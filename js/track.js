import { db } from './firebase-config.js';
import { 
  doc, 
  getDoc, 
  collection, 
  query, 
  where,
  orderBy, 
  getDocs 
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

document.addEventListener('DOMContentLoaded', () => {
  const loadingState = document.getElementById('loading-state');
  const errorState = document.getElementById('error-state');
  const resultsSection = document.getElementById('results-section');
  
  const urlParams = new URLSearchParams(window.location.search);
  const searchId = urlParams.get('id')?.trim();
  const searchType = (urlParams.get('type') || 'consignment').toLowerCase();
  
  if (!searchId) {
    errorState.style.display = 'block';
    document.getElementById('error-message').textContent = 'No consignment or invoice number provided.';
    return;
  }
  
  // UI Reset
  resultsSection.style.display = 'none';
  errorState.style.display = 'none';
  loadingState.style.display = 'block';
  
  const fetchShipment = async () => {
    try {
      let data = null;
      let actualTrackingNum = searchId;

      // Case 1: STRICT Search by Invoice Number
      if (searchType === 'invoice') {
        const shipmentsRef = collection(db, 'shipments');
        const qInvoice = query(shipmentsRef, where('invoiceNumber', '==', searchId));
        const querySnapshot = await getDocs(qInvoice);
        
        if (!querySnapshot.empty) {
          const docSnap = querySnapshot.docs[0];
          data = docSnap.data();
          actualTrackingNum = data.trackingNumber || docSnap.id;
        } else {
          // Case-insensitive / trimmed match strictly across invoiceNumber field only
          const allDocs = await getDocs(shipmentsRef);
          allDocs.forEach((d) => {
            const row = d.data();
            if (row.invoiceNumber && row.invoiceNumber.toString().trim().toLowerCase() === searchId.toLowerCase()) {
              data = row;
              actualTrackingNum = row.trackingNumber || d.id;
            }
          });
        }
      } 
      // Case 2: STRICT Search by Consignment / Tracking Number
      else {
        const docRef = doc(db, 'shipments', searchId);
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists()) {
          data = docSnap.data();
          actualTrackingNum = searchId;
        } else {
          // Check if cnote or trackingNumber matches case-insensitively, strictly without checking invoiceNumber
          const shipmentsRef = collection(db, 'shipments');
          const allDocs = await getDocs(shipmentsRef);
          allDocs.forEach((d) => {
            const row = d.data();
            const trackNum = (row.trackingNumber || d.id || '').toString().trim().toLowerCase();
            const cnoteNum = (row.cnote || '').toString().trim().toLowerCase();
            const target = searchId.toLowerCase();
            if (trackNum === target || cnoteNum === target) {
              data = row;
              actualTrackingNum = row.trackingNumber || d.id;
            }
          });
        }
      }
      
      if (!data) {
        loadingState.style.display = 'none';
        errorState.style.display = 'block';
        const typeLabel = searchType === 'invoice' ? 'Invoice Number' : 'Consignment Number';
        document.getElementById('error-message').textContent = `No shipment found matching ${typeLabel} "${searchId}". Please select the correct search option or verify the number.`;
        return;
      }
      
      // 2. Fetch Timeline Data using actual tracking number
      const timelineRef = collection(db, 'shipments', actualTrackingNum, 'timeline');
      const q = query(timelineRef, orderBy('timestamp', 'asc'));
      const querySnapshot = await getDocs(q);
      
      const timelineEntries = [];
      querySnapshot.forEach((doc) => {
        timelineEntries.push(doc.data());
      });
      
      // 3. Populate DOM & POD System
      populateShipmentDetails(data);
      setupPodDownload(data);
      
      // 4. Update Main Status Badge
      const mainBadge = document.getElementById('main-status-badge');
      const status = (data.status || 'Pending').toLowerCase();
      
      populateTimeline(timelineEntries, status);
      
      if (status === 'delivered') {
        mainBadge.textContent = 'Delivered';
        mainBadge.style.background = '#28a745';
      } else if (status === 'in transit') {
        mainBadge.textContent = 'In Transit';
        mainBadge.style.background = '#ffc107';
        mainBadge.style.color = '#333';
      } else if (status === 'cancelled') {
        mainBadge.textContent = 'Cancelled';
        mainBadge.style.background = '#dc3545';
      } else {
        mainBadge.textContent = data.status || 'Pending';
        mainBadge.style.background = '#007bff';
      }
      
      // 5. Show Results
      loadingState.style.display = 'none';
      resultsSection.style.display = 'block';
      
    } catch (error) {
      console.error("Error fetching shipment: ", error);
      loadingState.style.display = 'none';
      document.getElementById('error-message').textContent = 'An error occurred while fetching your shipment details. Please try again.';
      errorState.style.display = 'block';
    }
  };
  
  fetchShipment();
});

const populateShipmentDetails = (data) => {
  const fields = [
    'trackingNumber', 'invoiceNumber', 'packageCount', 'cnoteDate',
    'origin', 'destination', 'consignor', 'consignee', 'fromCity',
    'toCity', 'chargeableWeight', 'edd', 'eedd', 'cancelled',
    'currentLocation', 'eddReason', 'boxes', 'shipmentValue',
    'cnote', 'bookingDate', 'unloadingDate', 'pod'
  ];
  
  fields.forEach(field => {
    const el = document.getElementById(`val-${field}`);
    if (el) {
      el.textContent = data[field] || '-';
    }
  });
};

// Helper to automatically download file across browsers & Cloudinary
const triggerFileDownload = async (url, filename) => {
  try {
    // 1. Try Blob download for direct silent browser download
    const res = await fetch(url);
    if (!res.ok) throw new Error("Direct fetch failed");
    const blob = await res.blob();
    const blobUrl = window.URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();

    setTimeout(() => {
      window.URL.revokeObjectURL(blobUrl);
      if (document.body.contains(a)) document.body.removeChild(a);
    }, 1500);
  } catch (e) {
    // 2. Cloudinary fl_attachment Fallback
    let directUrl = url;
    if (url.includes('cloudinary.com') && url.includes('/upload/')) {
      const cleanName = filename.replace(/\.[^/.]+$/, "");
      directUrl = url.replace('/upload/', `/upload/fl_attachment:${encodeURIComponent(cleanName)}/`);
    }

    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = directUrl;
    a.target = '_blank';
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (document.body.contains(a)) document.body.removeChild(a);
    }, 1500);
  }
};

const setupPodDownload = (data) => {
  const downloadBtn = document.getElementById('download-pod');
  if (!downloadBtn) return;

  const podUrl = data.podUrl || (data.pod && (data.pod.startsWith('http') || data.pod.startsWith('data:')) ? data.pod : null);
  const status = (data.status || '').toLowerCase();
  const trackingNum = data.trackingNumber || 'Consignment';
  const isPdf = podUrl ? podUrl.toLowerCase().includes('.pdf') : false;
  const fileName = `POD_${trackingNum}.${isPdf ? 'pdf' : 'jpg'}`;

  if (podUrl) {
    // POD Document is attached and ready for direct automatic download
    downloadBtn.classList.add('ready');
    downloadBtn.classList.remove('disabled');
    downloadBtn.innerHTML = '<i class="fas fa-file-arrow-down"></i> Download Proof of Delivery (POD)';
    
    downloadBtn.onclick = async () => {
      downloadBtn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Downloading POD Document...';
      
      // Directly download file to device
      await triggerFileDownload(podUrl, fileName);

      setTimeout(() => {
        downloadBtn.innerHTML = '<i class="fas fa-check-circle"></i> Download Complete — Click to Download Again';
        setTimeout(() => {
          downloadBtn.innerHTML = '<i class="fas fa-file-arrow-down"></i> Download Proof of Delivery (POD)';
        }, 3000);
      }, 800);
    };
  } else {
    // POD Not yet attached
    if (status === 'delivered') {
      downloadBtn.classList.remove('ready');
      downloadBtn.classList.add('disabled');
      downloadBtn.innerHTML = '<i class="fas fa-file-signature"></i> POD Document Processing';
      downloadBtn.onclick = () => {
        alert("The physical Proof of Delivery receipt has been confirmed and the digital copy is currently being uploaded by the destination hub.");
      };
    } else {
      downloadBtn.classList.remove('ready');
      downloadBtn.classList.add('disabled');
      downloadBtn.innerHTML = '<i class="fas fa-clock"></i> POD Available Upon Delivery';
      downloadBtn.onclick = () => {
        alert("Proof of Delivery (POD) will be available for download once this consignment is successfully delivered to the consignee.");
      };
    }
  }
};

const populateTimeline = (entries, status = '') => {
  const list = document.getElementById('timelineList');
  list.innerHTML = '';
  
  if (entries.length === 0) {
    list.innerHTML = '<li>No timeline events recorded.</li>';
    return;
  }
  
  entries.forEach((entry, index) => {
    const isLast = index === entries.length - 1;
    const isDelivered = (entry.title && entry.title.toLowerCase().includes('deliver')) || (isLast && status === 'delivered');
    
    let liClass = 'timeline-item active';
    if (isLast && !isDelivered) liClass += ' current-location';
    if (isDelivered) liClass += ' delivered';
    
    const li = document.createElement('li');
    li.className = liClass;
    
    li.innerHTML = `
      <div class="timeline-status">
        <span>${entry.title || 'Event'}</span>
        <span class="status-badge">${entry.badge || ''}</span>
      </div>
      <div class="timeline-date">
        <i class="fas fa-map-marker-alt"></i> ${entry.location || 'Location Not Set'}<br>
        <i class="fas fa-clock"></i> ${entry.time || ''}
      </div>
    `;
    
    list.appendChild(li);
  });
};
