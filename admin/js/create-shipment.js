import { initAdminPage, showLoader, hideLoader } from './app.js';
import { createShipment, addTimelineEntry } from '../firebase/db.js';
import { uploadToCloudinary } from './cloudinary-upload.js';

initAdminPage('Create Shipment');

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('create-shipment-form');
  const submitBtn = document.getElementById('submit-btn');
  const previewBtn = document.getElementById('preview-btn');
  const toast = document.getElementById('toast');

  // Preview Modal Elements
  const previewModal = document.getElementById('preview-modal');
  const btnCloseModalX = document.getElementById('btn-close-modal-x');
  const btnModalEdit = document.getElementById('btn-modal-edit');
  const btnModalConfirm = document.getElementById('btn-modal-confirm');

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
  
  const showToast = (msg, isError = false) => {
    toast.textContent = msg;
    toast.style.background = isError ? 'var(--danger)' : 'var(--success)';
    toast.style.transform = 'translateY(0)';
    toast.style.opacity = '1';
    
    setTimeout(() => {
      toast.style.transform = 'translateY(100px)';
      toast.style.opacity = '0';
    }, 3000);
  };

  // Handle POD File Upload via Cloudinary
  const handlePodUpload = async (file) => {
    if (!file) return;

    // Show progress state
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
      podUrl.value = result.url;
      podPreviewName.textContent = file.name || 'POD_Receipt';
      podPreviewLink.href = result.url;

      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        podThumbImg.style.display = 'none';
        podThumbPdf.style.display = 'block';
      } else {
        podThumbPdf.style.display = 'none';
        podThumbImg.style.display = 'block';
        podThumbImg.src = result.url;
      }

      podPreviewCard.style.display = 'flex';
      showToast('POD Document uploaded to Cloudinary successfully!');
    } else {
      podDropZone.style.display = 'block';
      showToast(result.error || 'Failed to upload POD. Please try again.', true);
    }
  };

  // Dropzone click & drag events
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
        podDropZone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach(eventName => {
      podDropZone.addEventListener(eventName, (e) => {
        e.preventDefault();
        podDropZone.classList.remove('dragover');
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
      podPreviewCard.style.display = 'none';
      podDropZone.style.display = 'block';
    });
  }

  // Helper to extract current form values
  const getFormData = () => {
    return {
      trackingNumber: document.getElementById('trackingNumber').value.trim(),
      invoiceNumber: document.getElementById('invoiceNumber').value.trim(),
      packageCount: document.getElementById('packageCount').value.trim(),
      cnoteDate: document.getElementById('cnoteDate').value,
      origin: document.getElementById('origin').value.trim(),
      destination: document.getElementById('destination').value.trim(),
      consignor: document.getElementById('consignor').value.trim(),
      consignee: document.getElementById('consignee').value.trim(),
      fromCity: document.getElementById('fromCity').value.trim(),
      toCity: document.getElementById('toCity').value.trim(),
      chargeableWeight: document.getElementById('chargeableWeight').value.trim(),
      edd: document.getElementById('edd').value,
      eedd: document.getElementById('eedd').value,
      cancelled: document.getElementById('cancelled').value,
      currentLocation: document.getElementById('currentLocation').value.trim(),
      eddReason: document.getElementById('eddReason').value.trim(),
      boxes: document.getElementById('boxes').value.trim(),
      shipmentValue: document.getElementById('shipmentValue').value.trim(),
      cnote: document.getElementById('cnote').value.trim(),
      bookingDate: document.getElementById('bookingDate').value,
      unloadingDate: document.getElementById('unloadingDate').value,
      pod: document.getElementById('pod').value.trim(),
      podUrl: podUrl ? podUrl.value.trim() : '',
      status: document.getElementById('status').value
    };
  };

  // Open Preview Modal & Populate Values
  const openPreview = () => {
    const data = getFormData();

    if (!data.trackingNumber) {
      showToast('Please enter a Tracking Number to preview shipment', true);
      document.getElementById('trackingNumber').focus();
      return;
    }

    // Populate Banner
    document.getElementById('prev-trackingNumber').textContent = data.trackingNumber || '-';
    document.getElementById('prev-invoiceNumber').textContent = data.invoiceNumber || 'N/A';
    document.getElementById('prev-cnoteDate').textContent = data.cnoteDate || 'Not specified';
    document.getElementById('prev-status').textContent = data.status || 'Pending';

    // Status Badge
    const statusBadge = document.getElementById('prev-status-badge');
    const statusClean = (data.status || 'Pending').replace(/\s+/g, '');
    statusBadge.className = `badge-status ${statusClean}`;
    statusBadge.textContent = data.status || 'Pending';

    // Route & Parties
    document.getElementById('prev-consignor').textContent = data.consignor || 'Sender (Not Specified)';
    document.getElementById('prev-fromCity').textContent = data.fromCity ? `City: ${data.fromCity}` : 'City: -';
    document.getElementById('prev-origin').textContent = data.origin ? `Hub: ${data.origin}` : '';

    document.getElementById('prev-consignee').textContent = data.consignee || 'Receiver (Not Specified)';
    document.getElementById('prev-toCity').textContent = data.toCity ? `City: ${data.toCity}` : 'City: -';
    document.getElementById('prev-destination').textContent = data.destination ? `Hub: ${data.destination}` : '';

    // Cargo Details
    document.getElementById('prev-packageCount').textContent = data.packageCount ? `${data.packageCount} Pkgs` : '-';
    document.getElementById('prev-boxes').textContent = data.boxes || '-';
    document.getElementById('prev-chargeableWeight').textContent = data.chargeableWeight || '-';
    document.getElementById('prev-shipmentValue').textContent = data.shipmentValue || '-';
    document.getElementById('prev-cnote').textContent = data.cnote || '-';
    document.getElementById('prev-currentLocation').textContent = data.currentLocation || data.origin || '-';

    // Dates & Timeline
    document.getElementById('prev-bookingDate').textContent = data.bookingDate || '-';
    document.getElementById('prev-edd').textContent = data.edd || '-';
    document.getElementById('prev-eedd').textContent = data.eedd || '-';
    document.getElementById('prev-unloadingDate').textContent = data.unloadingDate || '-';
    document.getElementById('prev-eddReason').textContent = data.eddReason || 'On Schedule';
    
    let podPreviewText = data.pod || '';
    if (data.podUrl) {
      podPreviewText += (podPreviewText ? ' | ' : '') + 'Cloudinary Document Attached';
    }
    document.getElementById('prev-pod').textContent = podPreviewText || 'Pending Delivery Confirmation';

    previewModal.style.display = 'flex';
  };

  const closePreview = () => {
    previewModal.style.display = 'none';
  };

  // Preview Button Click
  if (previewBtn) {
    previewBtn.addEventListener('click', openPreview);
  }

  // Close Modal Buttons
  if (btnCloseModalX) btnCloseModalX.addEventListener('click', closePreview);
  if (btnModalEdit) btnModalEdit.addEventListener('click', closePreview);

  // Close when clicking outside modal card
  previewModal.addEventListener('click', (e) => {
    if (e.target === previewModal) {
      closePreview();
    }
  });

  // Confirm and Create from Modal
  if (btnModalConfirm) {
    btnModalConfirm.addEventListener('click', () => {
      closePreview();
      form.requestSubmit();
    });
  }

  // Form Submission
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const shipmentData = getFormData();
    if (!shipmentData.trackingNumber) {
      showToast('Tracking Number is required', true);
      return;
    }
    
    // Disable buttons & show loader
    const originalBtnHTML = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Saving...';
    submitBtn.disabled = true;
    if (previewBtn) previewBtn.disabled = true;
    showLoader();
    
    // Save to Firestore
    const result = await createShipment(shipmentData);
    
    if (result.success) {
      // Add initial timeline entry
      await addTimelineEntry(shipmentData.trackingNumber, {
        title: "Shipment Created",
        location: shipmentData.origin || shipmentData.fromCity || "Origin Hub",
        badge: shipmentData.status || "Pending",
        time: new Date().toLocaleString()
      });
      
      hideLoader();
      showToast(`Shipment #${shipmentData.trackingNumber} created successfully!`);
      form.reset();

      // Reset POD preview
      if (podUrl) podUrl.value = '';
      if (podFile) podFile.value = '';
      if (podPreviewCard) podPreviewCard.style.display = 'none';
      if (podDropZone) podDropZone.style.display = 'block';
    } else {
      hideLoader();
      showToast(result.error || 'Failed to create shipment', true);
    }
    
    submitBtn.innerHTML = originalBtnHTML;
    submitBtn.disabled = false;
    if (previewBtn) previewBtn.disabled = false;
  });
});
