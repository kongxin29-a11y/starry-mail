(function () {
  var saved = localStorage.getItem('relaymail.theme');
  var isDark = saved === 'dark';
  if (isDark) {
    document.documentElement.classList.add('dark');
  }
  var meta = document.getElementById('theme-color-meta');
  if (meta) {
    meta.setAttribute('content', isDark ? '#0B101B' : '#DCE4F0');
  }
})();
