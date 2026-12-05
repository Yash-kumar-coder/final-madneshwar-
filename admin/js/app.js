import { injectSidebar } from '../components/sidebar.js';
import { injectNavbar } from '../components/navbar.js';
import { checkAuth, logoutUser } from '../firebase/auth.js';

// Setup Admin Page Structure
export const initAdminPage = (pageTitle, requiresAuth = true) => {
  
  // Show loader initially
  showLoader();

  if (requiresAuth) {
    checkAuth(
      (user) => {
        // Authenticated
        setupLayout(pageTitle);
        hideLoader();
      },
      () => {
        // Not Authenticated - redirect to login
        window.location.href = 'index.html';
      }
    );
  } else {
    // For non-auth pages like login
    checkAuth(
      (user) => {
        // Already logged in, redirect to hub
        window.location.href = 'hub.html';
      },
      () => {
        hideLoader();
      }
    );
  }
};

const setupLayout = (pageTitle) => {
  // Inject components
  injectSidebar();
  injectNavbar(pageTitle);

  // Setup logout listener
  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      showLoader();
      logoutUser();
    });
  }
};

// Loader utilities
export const showLoader = () => {
  let loader = document.getElementById('global-loader');
  if (!loader) {
    loader = document.createElement('div');
    loader.id = 'global-loader';
    loader.className = 'loader-overlay';
    loader.innerHTML = '<div class="spinner"></div>';
    document.body.appendChild(loader);
  }
  loader.classList.add('active');
};

export const hideLoader = () => {
  const loader = document.getElementById('global-loader');
  if (loader) {
    loader.classList.remove('active');
  }
};
