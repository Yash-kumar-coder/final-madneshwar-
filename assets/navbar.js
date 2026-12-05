/**
 * Madneshwar Logistics - Enhanced Responsive Navigation & Dropdown Controller
 * Features: Right-to-Left Off-Canvas Drawer, Backdrop Overlay, Animated Dropdown Toggle
 */
document.addEventListener('DOMContentLoaded', () => {
  const header = document.getElementById('navbar') || document.querySelector('.site-header');
  const mobileToggle = document.getElementById('mobileToggle');
  const navMenu = document.getElementById('navMenu') || document.querySelector('.nav-capsule-wrapper');

  // Create or select backdrop overlay
  let backdrop = document.querySelector('.nav-backdrop');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.className = 'nav-backdrop';
    document.body.appendChild(backdrop);
  }

  // Helper: Open Drawer
  const openDrawer = () => {
    if (navMenu) navMenu.classList.add('mobile-active');
    if (backdrop) backdrop.classList.add('show');
    if (mobileToggle) {
      const icon = mobileToggle.querySelector('i');
      if (icon) {
        icon.classList.remove('fa-bars');
        icon.classList.add('fa-xmark');
      }
    }
    document.body.style.overflow = 'hidden'; // Prevent page background scrolling
  };

  // Helper: Close Drawer
  const closeDrawer = () => {
    if (navMenu) navMenu.classList.remove('mobile-active');
    if (backdrop) backdrop.classList.remove('show');
    if (mobileToggle) {
      const icon = mobileToggle.querySelector('i');
      if (icon) {
        icon.classList.remove('fa-xmark');
        icon.classList.add('fa-bars');
      }
    }
    document.body.style.overflow = '';
  };

  // 1. Sticky Header scroll effect
  if (header) {
    window.addEventListener('scroll', () => {
      if (window.scrollY > 15) {
        header.classList.add('scrolled');
      } else {
        header.classList.remove('scrolled');
      }
    });
  }

  // 2. Mobile Hamburger Toggle (Right to Left Slide on Hover or Click)
  if (mobileToggle && navMenu) {
    // Open full-screen drawer on hover
    mobileToggle.addEventListener('mouseenter', () => {
      if (window.innerWidth <= 1080 && !navMenu.classList.contains('mobile-active')) {
        openDrawer();
      }
    });

    // Toggle on click
    mobileToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      if (navMenu.classList.contains('mobile-active')) {
        closeDrawer();
      } else {
        openDrawer();
      }
    });
  }

  // Close drawer on backdrop tap
  backdrop.addEventListener('click', () => {
    closeDrawer();
  });

  // 3. Dropdown Menu: Arrow click toggles dropdown list, clicking link text navigates to page
  const dropdownItems = document.querySelectorAll('.nav-item');
  dropdownItems.forEach((item) => {
    const dropdownMenu = item.querySelector('.dropdown-menu');
    const chevron = item.querySelector('.fa-chevron-down');
    const chevronWrap = item.querySelector('.dropdown-chevron-btn');

    const toggleDropdown = (e) => {
      if (window.innerWidth <= 1080) {
        e.preventDefault();
        e.stopPropagation();
        if (dropdownMenu) {
          dropdownMenu.classList.toggle('show');
          item.classList.toggle('dropdown-open');
        }
      }
    };

    if (chevronWrap) {
      chevronWrap.addEventListener('click', toggleDropdown);
    } else if (chevron) {
      chevron.addEventListener('click', toggleDropdown);
    }
  });

  // Close mobile menu on Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && navMenu && navMenu.classList.contains('mobile-active')) {
      closeDrawer();
    }
  });
});
