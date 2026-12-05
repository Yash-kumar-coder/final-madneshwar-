export const injectNavbar = (title) => {
  const navbarHTML = `
    <div class="topbar">
      <button class="sidebar-toggle" id="sidebar-toggle">
        <i class="fas fa-bars"></i>
      </button>
      
      <div style="flex-grow: 1; margin-left: 20px;">
        <h2 class="page-title">${title}</h2>
      </div>

      <div class="user-profile">
        <div class="avatar">A</div>
        <span>Admin User</span>
      </div>
    </div>
  `;

  const mainContent = document.getElementById('main-content');
  if (mainContent) {
    mainContent.insertAdjacentHTML('afterbegin', navbarHTML);
  }

  // Sidebar toggle logic
  const toggleBtn = document.getElementById('sidebar-toggle');
  const sidebar = document.getElementById('sidebar');
  
  if (toggleBtn && sidebar) {
    toggleBtn.addEventListener('click', () => {
      sidebar.classList.toggle('show');
    });
  }
};
