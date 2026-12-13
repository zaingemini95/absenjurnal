<?php
declare(strict_types=1);
?>
<script>
  (function () {
    try {
      if (localStorage.getItem('theme') === 'dark') {
        document.documentElement.classList.add('dark');
      }
      var savedTheme = localStorage.getItem('color_theme') || 'navy';
      document.documentElement.setAttribute('data-color-theme', savedTheme);
    } catch (e) {}
  })();
</script>
<style id="app-theme-variables">
  :root,
  html[data-color-theme="navy"] {
    --theme-canvas: #F1F5F9;
    --theme-surface: #FFFFFF;
    --theme-chrome: #1E293B;
    --theme-chrome-hover: #334155;
    --theme-accent: #2563EB;
    --theme-accent-hover: #1D4ED8;
    --theme-accent-text: #2563EB;
    --theme-border-dark: #334155;
  }
  html.dark,
  html.dark[data-color-theme="navy"] {
    --theme-canvas: #0F172A;
    --theme-surface: #1E293B;
    --theme-chrome: #1E293B;
    --theme-chrome-hover: #334155;
    --theme-accent: #2563EB;
    --theme-accent-hover: #1D4ED8;
    --theme-accent-text: #60A5FA;
    --theme-border-dark: #334155;
  }

  html[data-color-theme="ocean"] {
    --theme-canvas: #EFF6FF;
    --theme-surface: #FFFFFF;
    --theme-chrome: #0C4A6E;
    --theme-chrome-hover: #075985;
    --theme-accent: #0284C7;
    --theme-accent-hover: #0369A1;
    --theme-accent-text: #0284C7;
    --theme-border-dark: #1E3A5F;
  }
  html.dark[data-color-theme="ocean"] {
    --theme-canvas: #081421;
    --theme-surface: #0F2236;
    --theme-chrome: #093956;
    --theme-chrome-hover: #0C4A6E;
    --theme-accent: #0284C7;
    --theme-accent-hover: #0369A1;
    --theme-accent-text: #38BDF8;
    --theme-border-dark: #1E3A5F;
  }

  html[data-color-theme="emerald"] {
    --theme-canvas: #ECFDF5;
    --theme-surface: #FFFFFF;
    --theme-chrome: #064E3B;
    --theme-chrome-hover: #065F46;
    --theme-accent: #059669;
    --theme-accent-hover: #047857;
    --theme-accent-text: #059669;
    --theme-border-dark: #1B4332;
  }
  html.dark[data-color-theme="emerald"] {
    --theme-canvas: #051711;
    --theme-surface: #0B261C;
    --theme-chrome: #064030;
    --theme-chrome-hover: #065F46;
    --theme-accent: #059669;
    --theme-accent-hover: #047857;
    --theme-accent-text: #34D399;
    --theme-border-dark: #1B4332;
  }

  html[data-color-theme="teal"] {
    --theme-canvas: #F0FDFA;
    --theme-surface: #FFFFFF;
    --theme-chrome: #134E4A;
    --theme-chrome-hover: #115E59;
    --theme-accent: #0D9488;
    --theme-accent-hover: #0F766E;
    --theme-accent-text: #0D9488;
    --theme-border-dark: #1D4044;
  }
  html.dark[data-color-theme="teal"] {
    --theme-canvas: #061717;
    --theme-surface: #0E2626;
    --theme-chrome: #10403C;
    --theme-chrome-hover: #115E59;
    --theme-accent: #0D9488;
    --theme-accent-hover: #0F766E;
    --theme-accent-text: #2DD4BF;
    --theme-border-dark: #1E4444;
  }

  html[data-color-theme="indigo"] {
    --theme-canvas: #EEF2FF;
    --theme-surface: #FFFFFF;
    --theme-chrome: #1E1B4B;
    --theme-chrome-hover: #312E81;
    --theme-accent: #4F46E5;
    --theme-accent-hover: #4338CA;
    --theme-accent-text: #4F46E5;
    --theme-border-dark: #2E2B5F;
  }
  html.dark[data-color-theme="indigo"] {
    --theme-canvas: #0B0A1E;
    --theme-surface: #151436;
    --theme-chrome: #1E1B4B;
    --theme-chrome-hover: #312E81;
    --theme-accent: #4F46E5;
    --theme-accent-hover: #4338CA;
    --theme-accent-text: #818CF8;
    --theme-border-dark: #2E2B5F;
  }

  html[data-color-theme="violet"] {
    --theme-canvas: #F5F3FF;
    --theme-surface: #FFFFFF;
    --theme-chrome: #3B0764;
    --theme-chrome-hover: #4C1D95;
    --theme-accent: #7C3AED;
    --theme-accent-hover: #6D28D9;
    --theme-accent-text: #7C3AED;
    --theme-border-dark: #3B235E;
  }
  html.dark[data-color-theme="violet"] {
    --theme-canvas: #120822;
    --theme-surface: #1E1136;
    --theme-chrome: #320954;
    --theme-chrome-hover: #4C1D95;
    --theme-accent: #7C3AED;
    --theme-accent-hover: #6D28D9;
    --theme-accent-text: #A78BFA;
    --theme-border-dark: #3B235E;
  }

  html[data-color-theme="amber"] {
    --theme-canvas: #FAF6EE;
    --theme-surface: #FFFFFF;
    --theme-chrome: #451A03;
    --theme-chrome-hover: #78350F;
    --theme-accent: #B45309;
    --theme-accent-hover: #92400E;
    --theme-accent-text: #B45309;
    --theme-border-dark: #4A321F;
  }
  html.dark[data-color-theme="amber"] {
    --theme-canvas: #170E07;
    --theme-surface: #26180D;
    --theme-chrome: #3D1805;
    --theme-chrome-hover: #78350F;
    --theme-accent: #D97706;
    --theme-accent-hover: #B45309;
    --theme-accent-text: #FBBF24;
    --theme-border-dark: #4A321F;
  }

  html[data-color-theme="rose"] {
    --theme-canvas: #FFF1F2;
    --theme-surface: #FFFFFF;
    --theme-chrome: #4C0519;
    --theme-chrome-hover: #881337;
    --theme-accent: #E11D48;
    --theme-accent-hover: #BE123C;
    --theme-accent-text: #E11D48;
    --theme-border-dark: #4F2030;
  }
  html.dark[data-color-theme="rose"] {
    --theme-canvas: #1A080E;
    --theme-surface: #2B1019;
    --theme-chrome: #450719;
    --theme-chrome-hover: #881337;
    --theme-accent: #E11D48;
    --theme-accent-hover: #BE123C;
    --theme-accent-text: #FB7185;
    --theme-border-dark: #4F2030;
  }

  html[data-color-theme="forest"] {
    --theme-canvas: #F2FBF4;
    --theme-surface: #FFFFFF;
    --theme-chrome: #143322;
    --theme-chrome-hover: #166534;
    --theme-accent: #15803D;
    --theme-accent-hover: #166534;
    --theme-accent-text: #15803D;
    --theme-border-dark: #21452F;
  }
  html.dark[data-color-theme="forest"] {
    --theme-canvas: #07160D;
    --theme-surface: #0F2618;
    --theme-chrome: #112B1C;
    --theme-chrome-hover: #166534;
    --theme-accent: #16A34A;
    --theme-accent-hover: #15803D;
    --theme-accent-text: #4ADE80;
    --theme-border-dark: #21452F;
  }

  html[data-color-theme="graphite"] {
    --theme-canvas: #F4F4F5;
    --theme-surface: #FFFFFF;
    --theme-chrome: #18181B;
    --theme-chrome-hover: #27272A;
    --theme-accent: #3F3F46;
    --theme-accent-hover: #27272A;
    --theme-accent-text: #3F3F46;
    --theme-border-dark: #3F3F46;
  }
  html.dark[data-color-theme="graphite"] {
    --theme-canvas: #101012;
    --theme-surface: #1B1B1F;
    --theme-chrome: #18181B;
    --theme-chrome-hover: #27272A;
    --theme-accent: #52525B;
    --theme-accent-hover: #3F3F46;
    --theme-accent-text: #D4D4D8;
    --theme-border-dark: #3F3F46;
  }

  html[data-color-theme] .app-canvas {
    background-color: var(--theme-canvas);
  }
  html[data-color-theme] .bg-\[\#1E293B\] {
    background-color: var(--theme-chrome);
  }
  html[data-color-theme] .hover\:bg-slate-800:hover {
    background-color: var(--theme-chrome-hover);
  }
  html[data-color-theme] .bg-blue-600 {
    background-color: var(--theme-accent);
  }
  html[data-color-theme] .hover\:bg-blue-700:hover {
    background-color: var(--theme-accent-hover);
  }
  html.dark[data-color-theme] .dark\:bg-blue-600 {
    background-color: var(--theme-accent);
  }
  html.dark[data-color-theme] .dark\:hover\:bg-blue-700:hover {
    background-color: var(--theme-accent-hover);
  }
  html[data-color-theme] .text-blue-600 {
    color: var(--theme-accent-text);
  }
  html.dark[data-color-theme] .dark\:text-blue-400 {
    color: var(--theme-accent-text);
  }
  html.dark[data-color-theme] .dark\:bg-slate-900 {
    background-color: var(--theme-canvas);
  }
  html.dark[data-color-theme] .dark\:bg-slate-800 {
    background-color: var(--theme-surface);
  }
  html.dark[data-color-theme] .dark\:bg-slate-800\/95 {
    background-color: color-mix(in srgb, var(--theme-surface) 95%, transparent);
  }
  html.dark[data-color-theme] .dark\:border-slate-700 {
    border-color: var(--theme-border-dark);
  }
</style>
