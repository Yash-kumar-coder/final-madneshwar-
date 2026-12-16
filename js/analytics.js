(function () {
  var URL_BASE = 'https://cgmhibhkfdiunjixdmwy.supabase.co';
  var KEY = 'sb_publishable_DqwG8PxBO1WXVNKZmWOpnQ_gGpAEBt7';
  var sent = false;

  function sendView() {
    if (sent) return;
    sent = true;
    try {
      var page = window.location.pathname || '/';
      var referrer = 'Direct';
      if (document.referrer) {
        try {
          var host = new URL(document.referrer).hostname.replace(/^www\./i, '');
          var ownHost = window.location.hostname.replace(/^www\./i, '');
          if (host && host !== ownHost) referrer = host;
        } catch (e) {
          referrer = 'Direct';
        }
      }
      var ua = navigator.userAgent || '';
      var device = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) ? 'Mobile' : 'Desktop';

      fetch(URL_BASE + '/rest/v1/page_views', {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          apikey: KEY,
          Authorization: 'Bearer ' + KEY,
          Prefer: 'return=minimal'
        },
        body: JSON.stringify({ page: page, referrer: referrer, device: device })
      }).catch(function () {});
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', sendView, { once: true });
  } else {
    sendView();
  }
})();
