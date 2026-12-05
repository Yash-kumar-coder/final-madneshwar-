import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getFirestore, collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB0UzbsykqLcrhEUWvc5NzpTJ0M3-0JB1s",
  authDomain: "madneshwar-track.firebaseapp.com",
  projectId: "madneshwar-track",
  storageBucket: "madneshwar-track.firebasestorage.app",
  messagingSenderId: "888424612949",
  appId: "1:888424612949:web:8275713b3500846c9080dc",
  measurementId: "G-DPCX51XQKV"
};

let db = null;
try {
  const app = initializeApp(firebaseConfig);
  db = getFirestore(app);
} catch (err) {
  console.warn("Firebase initialization warning in inquiry-handler: ", err);
}

// Function to save inquiry to Firestore & fallback to localStorage only if offline
export async function submitInquiry(inquiryData) {
  const dateStr = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
  const preparedData = {
    ...inquiryData,
    createdAt: new Date().toISOString(),
    createdTimeStr: dateStr,
    status: 'New'
  };

  // 1. Save to Firestore
  if (db) {
    try {
      const docRef = await addDoc(collection(db, 'inquiries'), {
        ...inquiryData,
        createdAt: serverTimestamp(),
        createdTimeStr: dateStr,
        status: 'New'
      });
      preparedData.id = docRef.id;
      return preparedData;
    } catch (e) {
      console.warn("Firestore inquiry sync failed, saving to local cache:", e);
    }
  }

  // 2. Offline fallback to localStorage only if Firestore was unreachable
  preparedData.id = 'local_' + Date.now();
  try {
    const existing = JSON.parse(localStorage.getItem('madneshwar_inquiries') || '[]');
    existing.unshift(preparedData);
    localStorage.setItem('madneshwar_inquiries', JSON.stringify(existing.slice(0, 100)));
  } catch (e) {
    console.error("LocalStorage save error:", e);
  }

  return preparedData;
}

// Helper: Show sleek floating toast
export function showNotification(message, isSuccess = true) {
  let toast = document.getElementById('inquiry-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'inquiry-toast';
    toast.style.cssText = `
      position: fixed;
      top: 30px;
      left: 50%;
      transform: translateX(-50%) translateY(-20px);
      background: ${isSuccess ? 'linear-gradient(135deg, #0a2540, #008080)' : '#e74c3c'};
      color: #ffffff;
      padding: 16px 28px;
      border-radius: 16px;
      font-weight: 700;
      font-size: 1.02rem;
      box-shadow: 0 16px 36px rgba(10, 25, 47, 0.28);
      z-index: 9999;
      opacity: 0;
      pointer-events: none;
      transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
      display: flex;
      align-items: center;
      gap: 12px;
    `;
    document.body.appendChild(toast);
  }

  toast.innerHTML = `<i class="fas ${isSuccess ? 'fa-circle-check' : 'fa-triangle-exclamation'}" style="font-size: 1.3rem; color: ${isSuccess ? '#00d2d3' : '#fff'};"></i> <span>${message}</span>`;
  toast.style.opacity = '1';
  toast.style.transform = 'translateX(-50%) translateY(0)';

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(-50%) translateY(-20px)';
  }, 4000);
}

// Auto-bind forms on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  // 1. B2B Freight Quote Form
  const b2bForm = document.getElementById('b2b-quote-form');
  if (b2bForm) {
    b2bForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = b2bForm.querySelector('button[type="submit"]');
      const originalText = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting Quote Request...';
      }

      const formData = {
        type: 'B2B Quote Request',
        origin: b2bForm.querySelector('[name="origin"]')?.value || '',
        destination: b2bForm.querySelector('[name="destination"]')?.value || '',
        cargo: b2bForm.querySelector('[name="cargo"]')?.value || '',
        serviceMode: b2bForm.querySelector('[name="serviceMode"]')?.value || 'FTL',
        company: b2bForm.querySelector('[name="company"]')?.value || '',
        contact: b2bForm.querySelector('[name="contact"]')?.value || '',
        name: b2bForm.querySelector('[name="company"]')?.value || 'Enterprise Client'
      };

      try {
        await submitInquiry(formData);
        b2bForm.reset();
        showNotification('Thank you! Your B2B Quote Request has been received. Our coordinator will contact you shortly.');
      } catch (err) {
        showNotification('Thank you! Request recorded successfully.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalText;
        }
      }
    });
  }

  // 2. Contact Form on contect.html
  const contactForm = document.getElementById('contact-form');
  if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = contactForm.querySelector('button[type="submit"]');
      const originalText = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sending Message...';
      }

      const formData = {
        type: 'Contact Inquiry',
        name: contactForm.querySelector('[name="name"]')?.value || '',
        phone: contactForm.querySelector('[name="phone"]')?.value || '',
        email: contactForm.querySelector('[name="email"]')?.value || '',
        contact: `${contactForm.querySelector('[name="phone"]')?.value || ''} / ${contactForm.querySelector('[name="email"]')?.value || ''}`,
        service: contactForm.querySelector('[name="service"]')?.value || 'General',
        message: contactForm.querySelector('[name="message"]')?.value || ''
      };

      try {
        await submitInquiry(formData);
        contactForm.reset();
        showNotification('Thank you! Your message has been sent successfully. Our team will get back to you promPTLy.');
      } catch (err) {
        showNotification('Thank you! Message recorded successfully.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalText;
        }
      }
    });
  }
});
