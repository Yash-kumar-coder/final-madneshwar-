import { initAdminPage, showLoader, hideLoader } from './app.js';
import { loginUser } from '../firebase/auth.js';

// Initialize page (checks auth and redirects if already logged in)
initAdminPage('Login', false);

document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('login-form');
  const errorMsg = document.getElementById('error-message');
  const loginBtn = document.getElementById('login-btn');

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    
    errorMsg.classList.remove('active');
    
    // UI Loading state
    const originalBtnText = loginBtn.innerHTML;
    loginBtn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Logging in...';
    loginBtn.disabled = true;
    showLoader();
    
    const result = await loginUser(email, password);
    
    if (result.success) {
      window.location.href = 'hub.html';
    } else {
      hideLoader();
      errorMsg.textContent = result.error || 'Invalid credentials. Please try again.';
      errorMsg.classList.add('active');
      loginBtn.innerHTML = originalBtnText;
      loginBtn.disabled = false;
    }
  });
});
