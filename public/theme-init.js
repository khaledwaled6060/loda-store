(function () {
  try {
    var stored = localStorage.getItem('loda-theme');
    var theme = stored === 'light' || stored === 'dark' ? stored : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f5f0e6' : '#070b11');
  } catch (error) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
})();
