export const injectSidebar = () => {
  const sidebarHTML = `
    <div class="sidebar" id="sidebar">
      <div class="sidebar-header">
        <img src="assets/images/logo.png" alt="Madneshwar Logistics" onerror="this.style.display='none'; this.parentElement.innerHTML='<h2>Madneshwar</h2>'" />
      </div>
      <div class="sidebar-nav">
        <a href="dashboard.html" class="sidebar-link" id="link-dashboard">
          <i class="fas fa-chart-pie"></i> Tracking Dashboard
        </a>
        <a href="messages.html" class="sidebar-link" id="link-messages">
          <i class="fas fa-comments"></i> Messages & Quotes
        </a>
        <a href="shipment-list.html" class="sidebar-link" id="link-list">
          <i class="fas fa-list"></i> Shipment List
        </a>
        <a href="create-shipment.html" class="sidebar-link" id="link-create">
          <i class="fas fa-plus-circle"></i> Create Shipment
        </a>
        <a href="hub.html" class="sidebar-link" id="link-hub">
          <i class="fas fa-cubes"></i> Admin Hub
        </a>
      </div>
      <div class="sidebar-footer">
        <button id="logout-btn" class="btn btn-danger btn-block">
          <i class="fas fa-sign-out-alt"></i> Logout
        </button>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('afterbegin', sidebarHTML);

  // Set active link
  const currentPath = window.location.pathname;
  if (currentPath.includes('dashboard.html')) {
    document.getElementById('link-dashboard')?.classList.add('active');
  } else if (currentPath.includes('messages.html')) {
    document.getElementById('link-messages')?.classList.add('active');
  } else if (currentPath.includes('shipment-list.html') || currentPath.includes('shipment-details.html') || currentPath.includes('edit-shipment.html')) {
    document.getElementById('link-list')?.classList.add('active');
  } else if (currentPath.includes('create-shipment.html')) {
    document.getElementById('link-create')?.classList.add('active');
  } else if (currentPath.includes('hub.html')) {
    document.getElementById('link-hub')?.classList.add('active');
  }
};
