import { supabase, isSupabaseConfigured } from '../js/supabase-client.js';

export async function submitInquiry(inquiryData) {
  if (!supabase && !isSupabaseConfigured()) {
    throw new Error('Inquiry service is not configured yet.');
  }

  const payload = {
    type: inquiryData.type || 'Contact Inquiry',
    name: (inquiryData.name || '').trim() || 'Client',
    company: (inquiryData.company || '').trim() || null,
    phone: (inquiryData.phone || '').trim() || null,
    email: (inquiryData.email || '').trim() || null,
    origin: (inquiryData.origin || '').trim() || null,
    destination: (inquiryData.destination || '').trim() || null,
    cargo: (inquiryData.cargo || '').trim() || null,
    service_mode: (inquiryData.serviceMode || inquiryData.service || '').trim() || null,
    message: (inquiryData.message || '').trim() || null,
    status: 'New'
  };

  const { error } = await supabase.from('inquiries').insert([payload]);
  if (error) {
    throw new Error(error.message || 'Failed to submit inquiry.');
  }
  return payload;
}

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
      color: #ffffff;
      padding: 16px 28px;
      border-radius: 16px;
      font-weight: 700;
      font-size: 1rem;
      box-shadow: 0 16px 36px rgba(10, 25, 47, 0.28);
      z-index: 9999;
      opacity: 0;
      pointer-events: none;
      transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
      display: flex;
      align-items: center;
      gap: 12px;
      max-width: 90vw;
    `;
    const icon = document.createElement('i');
    icon.id = 'inquiry-toast-icon';
    const span = document.createElement('span');
    span.id = 'inquiry-toast-text';
    toast.appendChild(icon);
    toast.appendChild(span);
    document.body.appendChild(toast);
  }

  toast.style.background = isSuccess
    ? 'linear-gradient(135deg, #0a2540, #008080)'
    : '#dc2626';
  const icon = document.getElementById('inquiry-toast-icon');
  icon.className = `fas ${isSuccess ? 'fa-circle-check' : 'fa-triangle-exclamation'}`;
  icon.style.fontSize = '1.25rem';
  icon.style.color = isSuccess ? '#00d2d3' : '#ffffff';
  document.getElementById('inquiry-toast-text').textContent = message;

  toast.style.opacity = '1';
  toast.style.transform = 'translateX(-50%) translateY(0)';

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(-50%) translateY(-20px)';
  }, 4000);
}

document.addEventListener('DOMContentLoaded', () => {
  const b2bForm = document.getElementById('b2b-quote-form');
  if (b2bForm) {
    b2bForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = b2bForm.querySelector('button[type="submit"]');
      const originalText = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting Quote Request...';
      }

      const company = b2bForm.querySelector('[name="company"]')?.value || '';
      const contact = b2bForm.querySelector('[name="contact"]')?.value || '';

      try {
        await submitInquiry({
          type: 'B2B Quote Request',
          origin: b2bForm.querySelector('[name="origin"]')?.value || '',
          destination: b2bForm.querySelector('[name="destination"]')?.value || '',
          cargo: b2bForm.querySelector('[name="cargo"]')?.value || '',
          serviceMode: b2bForm.querySelector('[name="serviceMode"]')?.value || 'FTL',
          company,
          phone: contact,
          name: company || 'Enterprise Client'
        });
        b2bForm.reset();
        showNotification('Thank you! Your B2B Quote Request has been received.');
      } catch (err) {
        console.error(err);
        showNotification('Could not send request right now. Please call or WhatsApp +91 7678387423.', false);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalText;
        }
      }
    });
  }

  const contactForm = document.getElementById('contact-form');
  if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = contactForm.querySelector('button[type="submit"]');
      const originalText = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending Message...';
      }

      try {
        await submitInquiry({
          type: 'Contact Inquiry',
          name: contactForm.querySelector('[name="name"]')?.value || '',
          phone: contactForm.querySelector('[name="phone"]')?.value || '',
          email: contactForm.querySelector('[name="email"]')?.value || '',
          service: contactForm.querySelector('[name="service"]')?.value || 'General',
          message: contactForm.querySelector('[name="message"]')?.value || ''
        });
        contactForm.reset();
        showNotification('Thank you! Your message has been sent. Our team will get back to you shortly.');
      } catch (err) {
        console.error(err);
        showNotification('Could not send message right now. Please call or WhatsApp +91 7678387423.', false);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalText;
        }
      }
    });
  }
});
