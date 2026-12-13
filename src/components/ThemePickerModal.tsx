import React, { useEffect } from 'react';
import { Check, Moon, Palette, RotateCcw, Sun, X } from 'lucide-react';
import { ThemeId } from '../types/app';
import { DEFAULT_THEME_ID, THEME_PRESETS } from '../data/themes';

interface ThemePickerContentProps {
  colorTheme: ThemeId;
  darkMode: boolean;
  onSelectTheme: (themeId: ThemeId) => void;
  onSetDarkMode: (isDark: boolean) => void;
}

export const ThemePickerContent: React.FC<ThemePickerContentProps> = ({
  colorTheme,
  darkMode,
  onSelectTheme,
  onSetDarkMode,
}) => {
  const activePreset =
    THEME_PRESETS.find((t) => t.id === colorTheme) ?? THEME_PRESETS[0];

  return (
    <div className="space-y-5">
      {/* Mode Terang / Gelap */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-700">
        <div>
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            Mode Kecerahan
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tema aktif: {activePreset.name} ·{' '}
            {darkMode ? 'Mode Gelap' : 'Mode Terang'}
          </p>
        </div>
        <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-700/70 gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onSetDarkMode(false)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              !darkMode
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>Mode Terang</span>
          </button>
          <button
            type="button"
            onClick={() => onSetDarkMode(true)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              darkMode
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>Mode Gelap</span>
          </button>
        </div>
      </div>

      {/* Pilihan 10 Palet Tema */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            Pilihan Palet Tema ({THEME_PRESETS.length} Tema)
          </div>
          {(colorTheme !== DEFAULT_THEME_ID || darkMode) && (
            <button
              type="button"
              onClick={() => {
                onSelectTheme(DEFAULT_THEME_ID);
                onSetDarkMode(false);
              }}
              className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Bawaan</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {THEME_PRESETS.map((preset) => {
            const selected = preset.id === colorTheme;
            const canvasPreview = darkMode
              ? preset.canvasDark
              : preset.canvasLight;
            const cardPreview = darkMode ? preset.surfaceDark : '#FFFFFF';

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectTheme(preset.id)}
                className={`text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3.5 ${
                  selected
                    ? 'border-blue-600 dark:border-blue-400 ring-2 ring-blue-500/20 bg-slate-50/80 dark:bg-slate-700/40'
                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                {/* Mini UI Swatch Preview */}
                <div
                  className="w-16 h-12 rounded-xl overflow-hidden border border-slate-200/80 dark:border-slate-600/80 shrink-0 flex"
                  style={{ backgroundColor: canvasPreview }}
                  aria-hidden="true"
                >
                  <div
                    className="w-5 h-full flex flex-col justify-between p-1"
                    style={{ backgroundColor: preset.chrome }}
                  >
                    <span
                      className="block w-full h-1.5 rounded-sm"
                      style={{ backgroundColor: preset.accent }}
                    />
                    <span className="block w-2/3 h-1 rounded-sm bg-white/30" />
                  </div>
                  <div className="flex-1 p-1.5 flex flex-col justify-between">
                    <div
                      className="w-full h-2.5 rounded-sm"
                      style={{ backgroundColor: preset.chrome }}
                    />
                    <div
                      className="w-full flex-1 mt-1 rounded-sm p-1 flex items-end justify-end"
                      style={{ backgroundColor: cardPreview }}
                    >
                      <span
                        className="block w-4 h-1.5 rounded-sm"
                        style={{ backgroundColor: preset.accent }}
                      />
                    </div>
                  </div>
                </div>

                {/* Info & Active Check */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {preset.name}
                    </span>
                    {selected && (
                      <span
                        className="w-5 h-5 rounded-full text-white flex items-center justify-center shrink-0"
                        style={{ backgroundColor: preset.accent }}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2 leading-relaxed">
                    {preset.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface ThemePickerModalProps {
  open: boolean;
  onClose: () => void;
  colorTheme: ThemeId;
  darkMode: boolean;
  onSelectTheme: (themeId: ThemeId) => void;
  onSetDarkMode: (isDark: boolean) => void;
}

export const ThemePickerModal: React.FC<ThemePickerModalProps> = ({
  open,
  onClose,
  colorTheme,
  darkMode,
  onSelectTheme,
  onSetDarkMode,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="theme-modal-title"
    >
      <div
        className="bg-white dark:bg-slate-800 rounded-3xl max-w-2xl w-full max-h-[88vh] flex flex-col border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#1E293B] text-white px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <Palette className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="theme-modal-title" className="text-base font-bold truncate">
                Tema &amp; Tampilan Aplikasi
              </h2>
              <p className="text-xs text-slate-300 truncate">
                Pilih kombinasi palet warna dan mode kecerahan sesuai kenyamanan Anda
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pemilih tema"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 md:p-6 overflow-y-auto flex-1">
          <ThemePickerContent
            colorTheme={colorTheme}
            darkMode={darkMode}
            onSelectTheme={onSelectTheme}
            onSetDarkMode={onSetDarkMode}
          />
        </div>

        <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-700 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
