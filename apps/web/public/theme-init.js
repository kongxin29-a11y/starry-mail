(function () {
  var saved = localStorage.getItem('relaymail.theme');
  var isDark = saved === 'dark';
  if (!saved) {
    try {
      var raw = localStorage.getItem('starrymail.configCache');
      if (raw) {
        var parsed = JSON.parse(raw);
        isDark = parsed && parsed.defaultTheme === 'dark';
      }
    } catch (e) {
      // ignore invalid cache
    }
  }
  if (isDark) {
    document.documentElement.classList.add('dark');
  }
  var meta = document.getElementById('theme-color-meta');
  if (meta) {
    meta.setAttribute('content', isDark ? '#090B10' : '#DCE4F0');
  }
})();
