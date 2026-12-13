<?php
declare(strict_types=1);
?>
<!-- Modal Pemilih Tema Tampilan (10 Pilihan Palet + Mode Terang/Gelap) -->
<div id="theme-picker-modal" class="fixed inset-0 z-50 hidden bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4" onclick="closeThemeModal()" role="dialog" aria-modal="true" aria-labelledby="php-theme-modal-title">
  <div class="bg-white dark:bg-slate-800 rounded-3xl max-w-2xl w-full max-h-[88vh] flex flex-col border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden" onclick="event.stopPropagation()">
    <div class="bg-[#1E293B] text-white px-6 py-4 flex items-center justify-between gap-3 shrink-0">
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
          </svg>
        </div>
        <div class="min-w-0">
          <h2 id="php-theme-modal-title" class="text-base font-bold truncate">Tema &amp; Tampilan Aplikasi</h2>
          <p class="text-xs text-slate-300 truncate">Pilih kombinasi palet warna dan mode kecerahan sesuai kenyamanan Anda</p>
        </div>
      </div>
      <button type="button" onclick="closeThemeModal()" aria-label="Tutup pemilih tema" class="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
    <div id="theme-modal-body" class="p-5 md:p-6 overflow-y-auto flex-1"></div>
    <div class="px-6 py-3.5 border-t border-slate-100 dark:border-slate-700 flex justify-end shrink-0">
      <button type="button" onclick="closeThemeModal()" class="px-5 py-2 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold transition-colors">Selesai</button>
    </div>
  </div>
</div>

<script>
  window.APP_THEME_PRESETS = [
    { id: 'navy', name: 'Navy Klasik', desc: 'Biru dongker formal dengan aksen biru cerah', chrome: '#1E293B', accent: '#2563EB', canvasLight: '#F1F5F9', canvasDark: '#0F172A', surfaceDark: '#1E293B' },
    { id: 'ocean', name: 'Biru Samudra', desc: 'Nuansa biru laut dalam yang segar dan jernih', chrome: '#0C4A6E', accent: '#0284C7', canvasLight: '#EFF6FF', canvasDark: '#081421', surfaceDark: '#0F2236' },
    { id: 'emerald', name: 'Zamrud Sekolah', desc: 'Hijau zamrud sejuk khas lingkungan pendidikan', chrome: '#064E3B', accent: '#059669', canvasLight: '#ECFDF5', canvasDark: '#051711', surfaceDark: '#0B261C' },
    { id: 'teal', name: 'Teal Modern', desc: 'Toska elegan dengan kontras bersih dan tenang', chrome: '#134E4A', accent: '#0D9488', canvasLight: '#F0FDFA', canvasDark: '#061717', surfaceDark: '#0E2626' },
    { id: 'indigo', name: 'Indigo Akademik', desc: 'Biru nila akademis yang fokus dan berwibawa', chrome: '#1E1B4B', accent: '#4F46E5', canvasLight: '#EEF2FF', canvasDark: '#0B0A1E', surfaceDark: '#151436' },
    { id: 'violet', name: 'Violet Kreatif', desc: 'Ungu tua modern dengan sorotan warna tegas', chrome: '#3B0764', accent: '#7C3AED', canvasLight: '#F5F3FF', canvasDark: '#120822', surfaceDark: '#1E1136' },
    { id: 'amber', name: 'Terakota Hangat', desc: 'Kertas hangat dengan aksen amber keemasan', chrome: '#451A03', accent: '#B45309', canvasLight: '#FAF6EE', canvasDark: '#170E07', surfaceDark: '#26180D' },
    { id: 'rose', name: 'Marun Nusantara', desc: 'Merah marun berkarakter dengan kontras tinggi', chrome: '#4C0519', accent: '#E11D48', canvasLight: '#FFF1F2', canvasDark: '#1A080E', surfaceDark: '#2B1019' },
    { id: 'forest', name: 'Hutan Pinus', desc: 'Hijau daun alami yang nyaman untuk pemakaian lama', chrome: '#143322', accent: '#15803D', canvasLight: '#F2FBF4', canvasDark: '#07160D', surfaceDark: '#0F2618' },
    { id: 'graphite', name: 'Grafit Minimalis', desc: 'Monokrom arang netral tanpa distraksi warna', chrome: '#18181B', accent: '#3F3F46', canvasLight: '#F4F4F5', canvasDark: '#101012', surfaceDark: '#1B1B1F' }
  ];

  function getActiveColorThemeId() {
    var saved = localStorage.getItem('color_theme') || 'navy';
    var exists = window.APP_THEME_PRESETS.some(function (t) { return t.id === saved; });
    return exists ? saved : 'navy';
  }

  function renderThemePickerInto(containerId) {
    var container = document.getElementById(containerId);
    if (!container) return;
    var activeId = getActiveColorThemeId();
    var isDark = document.documentElement.classList.contains('dark');
    var activeObj = window.APP_THEME_PRESETS.find(function (t) { return t.id === activeId; }) || window.APP_THEME_PRESETS[0];

    var cardsHtml = window.APP_THEME_PRESETS.map(function (t) {
      var selected = t.id === activeId;
      var canvasPrev = isDark ? t.canvasDark : t.canvasLight;
      var cardPrev = isDark ? t.surfaceDark : '#FFFFFF';
      return '<button type="button" onclick="setColorTheme(\'' + t.id + '\')" class="text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3.5 ' +
        (selected ? 'border-blue-600 dark:border-blue-400 ring-2 ring-blue-500/20 bg-slate-50/80 dark:bg-slate-700/40' : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600') + '">' +
        '<div class="w-16 h-12 rounded-xl overflow-hidden border border-slate-200/80 dark:border-slate-600/80 shrink-0 flex" style="background-color:' + canvasPrev + '">' +
          '<div class="w-5 h-full flex flex-col justify-between p-1" style="background-color:' + t.chrome + '">' +
            '<span class="block w-full h-1.5 rounded-sm" style="background-color:' + t.accent + '"></span>' +
            '<span class="block w-2/3 h-1 rounded-sm bg-white/30"></span>' +
          '</div>' +
          '<div class="flex-1 p-1.5 flex flex-col justify-between">' +
            '<div class="w-full h-2.5 rounded-sm" style="background-color:' + t.chrome + '"></div>' +
            '<div class="w-full flex-1 mt-1 rounded-sm p-1 flex items-end justify-end" style="background-color:' + cardPrev + '">' +
              '<span class="block w-4 h-1.5 rounded-sm" style="background-color:' + t.accent + '"></span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="min-w-0 flex-1">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<span class="text-sm font-bold text-slate-900 dark:text-white truncate">' + t.name + '</span>' +
            (selected ? '<span class="w-5 h-5 rounded-full text-white flex items-center justify-center shrink-0 text-[11px] font-bold" style="background-color:' + t.accent + '">&#10003;</span>' : '') +
          '</div>' +
          '<p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">' + t.desc + '</p>' +
        '</div>' +
      '</button>';
    }).join('');

    container.innerHTML =
      '<div class="space-y-5">' +
        '<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-700">' +
          '<div>' +
            '<div class="text-sm font-bold text-slate-900 dark:text-white">Mode Kecerahan</div>' +
            '<p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Tema aktif: ' + activeObj.name + ' &middot; ' + (isDark ? 'Mode Gelap' : 'Mode Terang') + '</p>' +
          '</div>' +
          '<div class="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-700/70 gap-1 shrink-0">' +
            '<button type="button" onclick="setDarkModeExplicit(false)" class="px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ' + (!isDark ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-300') + '">Mode Terang</button>' +
            '<button type="button" onclick="setDarkModeExplicit(true)" class="px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ' + (isDark ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300') + '">Mode Gelap</button>' +
          '</div>' +
        '</div>' +
        '<div>' +
          '<div class="flex items-center justify-between gap-2 mb-3">' +
            '<div class="text-sm font-bold text-slate-900 dark:text-white">Pilihan Palet Tema (' + window.APP_THEME_PRESETS.length + ' Tema)</div>' +
            ((activeId !== 'navy' || isDark) ? '<button type="button" onclick="resetThemeDefaults()" class="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline">Reset Bawaan</button>' : '') +
          '</div>' +
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' + cardsHtml + '</div>' +
        '</div>' +
      '</div>';
  }

  function syncThemeUI() {
    var isDark = document.documentElement.classList.contains('dark');
    var activeId = getActiveColorThemeId();
    document.documentElement.setAttribute('data-color-theme', activeId);
    var activeObj = window.APP_THEME_PRESETS.find(function (t) { return t.id === activeId; }) || window.APP_THEME_PRESETS[0];

    document.querySelectorAll('.dark-mode-label').forEach(function (el) {
      el.textContent = isDark ? 'Mode Terang' : 'Mode Gelap';
    });
    document.querySelectorAll('.active-theme-name').forEach(function (el) {
      el.textContent = 'Tema: ' + activeObj.name;
    });
    document.querySelectorAll('.active-theme-dot').forEach(function (el) {
      el.style.backgroundColor = activeObj.accent;
    });

    renderThemePickerInto('theme-modal-body');
    renderThemePickerInto('profil-theme-picker');
  }

  function setColorTheme(themeId) {
    localStorage.setItem('color_theme', themeId);
    syncThemeUI();
  }

  function setDarkModeExplicit(isDark) {
    document.documentElement.classList.toggle('dark', Boolean(isDark));
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    syncThemeUI();
  }

  function toggleDarkMode() {
    var isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    syncThemeUI();
  }

  function resetThemeDefaults() {
    localStorage.setItem('color_theme', 'navy');
    document.documentElement.classList.remove('dark');
    localStorage.setItem('theme', 'light');
    syncThemeUI();
  }

  function openThemeModal() {
    var modal = document.getElementById('theme-picker-modal');
    if (modal) {
      syncThemeUI();
      modal.classList.remove('hidden');
    }
  }

  function closeThemeModal() {
    var modal = document.getElementById('theme-picker-modal');
    if (modal) modal.classList.add('hidden');
  }

  function openMobileMenuDrawer() {
    var drawer = document.getElementById('mobile-menu-drawer');
    if (drawer) drawer.classList.remove('hidden');
  }

  function closeMobileMenuDrawer() {
    var drawer = document.getElementById('mobile-menu-drawer');
    if (drawer) drawer.classList.add('hidden');
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeThemeModal();
      closeMobileMenuDrawer();
    }
  });
  document.addEventListener('DOMContentLoaded', syncThemeUI);
  syncThemeUI();
</script>
</body>
</html>
