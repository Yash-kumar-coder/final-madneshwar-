import { initAdminPage, showLoader, hideLoader } from './app.js';
import { getShipment, updateShipment, addTimelineEntry } from '../firebase/db.js';
import { uploadToCloudinary } from './cloudinary-upload.js';

initAdminPage('Edit Shipment');

document.addEventListener('DOMContentLoaded', async () => {
  // Get tracking number from URL
  const urlParams = new URLSearchParams(window.location.search);
  const trackingNumber = urlParams.get('id');
  
  if (!trackingNumber) {
    alert("No shipment selected");
    window.location.href = 'shipment-list.html';
    return;
  }

  // POD Upload Elements
  const podFile = document.getElementById('podFile');
  const podUrl = document.getElementById('podUrl');
  const podDropZone = document.getElementById('pod-drop-zone');
  const podUploadingState = document.getElementById('pod-uploading-state');
  const podUploadStatus = document.getElementById('pod-upload-status');
  const podProgressBar = document.getElementById('pod-progress-bar');
  const podPreviewCard = document.getElementById('pod-preview-card');
  const podThumbImg = document.getElementById('pod-thumb-img');
  const podThumbPdf = document.getElementById('pod-thumb-pdf');
  const podPreviewName = document.getElementById('pod-preview-name');
  const podPreviewLink = document.getElementById('pod-preview-link');
  const btnRemovePod = document.getElementById('btn-remove-pod');
  
  const displayPodPreview = (url, fileName = "POD_Document") => {
    if (!url) {
      podPreviewCard.style.display = 'none';
      podDropZone.style.display = 'block';
      return;
    }
    podUrl.value = url;
    podPreviewName.textContent = fileName;
    podPreviewLink.href = url;

    const isPdf = url.toLowerCase().includes('.pdf');
    if (isPdf) {
      podThumbImg.style.display = 'none';
      podThumbPdf.style.display = 'block';
    } else {
      podThumbPdf.style.display = 'none';
      podThumbImg.style.display = 'block';
      podThumbImg.src = url;
    }
    podDropZone.style.display = 'none';
    podPreviewCard.style.display = 'flex';
  };

  // Handle POD File Upload via Cloudinary
  const handlePodUpload = async (file) => {
    if (!file) return;

    podDropZone.style.display = 'none';
    podPreviewCard.style.display = 'none';
    podUploadingState.style.display = 'block';
    podProgressBar.style.width = '0%';
    podUploadStatus.textContent = 'Uploading to Cloudinary CDN (0%)...';

    const result = await uploadToCloudinary(file, (percent) => {
      podProgressBar.style.width = `${percent}%`;
      podUploadStatus.textContent = `Uploading to Cloudinary CDN (${percent}%)...`;
    });

    podUploadingState.style.display = 'none';

    if (result.success && result.url) {
      displayPodPreview(result.url, file.name || 'POD_Receipt');
      alert('POD Document uploaded to Cloudinary successfully!');
    } else {
      podDropZone.style.display = 'block';
      alert(result.error || 'Failed to upload POD. Please try again.');
    }
  };

  // Dropzone events
  if (podDropZone && podFile) {
    podDropZone.addEventListener('click', () => podFile.click());

    podFile.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        handlePodUpload(e.target.files[0]);
      }
    });

    ['dragenter', 'dragover'].forEach(eventName => {
      podDropZone.addEventListener(eventName, (e) => {
        e.preventDefault();
        podDropZone.style.borderColor = 'var(--teal)';
      });
    });

    ['dragleave', 'drop'].forEach(eventName => {
      podDropZone.addEventListener(eventName, (e) => {
        e.preventDefault();
        podDropZone.style.borderColor = '#cbd5e1';
      });
    });

    podDropZone.addEventListener('drop', (e) => {
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handlePodUpload(e.dataTransfer.files[0]);
      }
    });
  }

  // Remove POD button
  if (btnRemovePod) {
    btnRemovePod.addEventListener('click', (e) => {
      e.stopPropagation();
      podUrl.value = '';
      podFile.value = '';
      displayPodPreview(null);
    });
  }
  
  // Load data
  const result = await getShipment(trackingNumber);
  if (result.success) {
    const s = result.data;
    
    // Populate form
    document.getElementById('trackingNumber').value = s.trackingNumber;
    document.getElementById('invoiceNumber').value = s.invoiceNumber || '';
    document.getElementById('status').value = s.status || 'Pending';
    document.getElementById('currentLocation').value = s.currentLocation || '';
    document.getElementById('origin').value = s.origin || '';
    document.getElementById('destination').value = s.destination || '';
    document.getElementById('consignor').value = s.consignor || '';
    document.getElementById('consignee').value = s.consignee || '';
    document.getElementById('chargeableWeight').value = s.chargeableWeight || '';
    document.getElementById('edd').value = s.edd || '';
    document.getElementById('pod').value = s.pod || '';
    
    if (s.podUrl) {
      displayPodPreview(s.podUrl, 'Attached_POD_Receipt');
    }
    
    // Setup timeline default time
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    document.getElementById('t-time').value = now.toISOString().slice(0, 16);
    
  } else {
    alert("Shipment not found");
    window.location.href = 'shipment-list.html';
  }
  
  // Update Data Form
  const editForm = document.getElementById('edit-shipment-form');
  editForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showLoader();
    
    const updateData = {
      invoiceNumber: document.getElementById('invoiceNumber').value,
      status: document.getElementById('status').value,
      currentLocation: document.getElementById('currentLocation').value,
      origin: document.getElementById('origin').value,
      destination: document.getElementById('destination').value,
      consignor: document.getElementById('consignor').value,
      consignee: document.getElementById('consignee').value,
      chargeableWeight: document.getElementById('chargeableWeight').value,
      edd: document.getElementById('edd').value,
      pod: document.getElementById('pod').value,
      podUrl: podUrl ? podUrl.value.trim() : ''
    };
    
    const res = await updateShipment(trackingNumber, updateData);
    hideLoader();
    if (res.success) {
      alert("Shipment updated successfully!");
    } else {
      alert("Error updating shipment");
    }
  });
  
  // Add Timeline Form
  const timelineForm = document.getElementById('add-timeline-form');
  timelineForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showLoader();
    
    const timeVal = document.getElementById('t-time').value;
    const formattedTime = new Date(timeVal).toLocaleString();
    
    const timelineData = {
      title: document.getElementById('t-title').value,
      location: document.getElementById('t-location').value,
      badge: document.getElementById('t-badge').value,
      time: formattedTime
    };
    
    const res = await addTimelineEntry(trackingNumber, timelineData);
    
    // Automatically update current location and status based on event
    const statusVal = document.getElementById('status').value;
    await updateShipment(trackingNumber, { 
      currentLocation: timelineData.location,
      status: timelineData.title.toLowerCase().includes('deliver') ? 'Delivered' : statusVal
    });
    
    hideLoader();
    if (res.success) {
      alert("Timeline event added successfully!");
      timelineForm.reset();
      
      const newNow = new Date();
      newNow.setMinutes(newNow.getMinutes() - newNow.getTimezoneOffset());
      document.getElementById('t-time').value = newNow.toISOString().slice(0, 16);
    } else {
      alert("Error adding timeline event");
    }
  });
});
