import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdminTab,
  AppDatabase,
  AttendanceStatus,
  DayName,
  GoogleSheetsConfig,
  PageRoute,
  StudentAttendanceCode,
  TeachingStatus,
  ThemeId,
} from './types/app';
import {
  createDefaultKategoriPenilaian,
  createInitialDatabase,
  DEFAULT_HARI_KERJA,
  haversineDistanceMeters,
  todayIso,
} from './data/seedData';
import {
  applyThemeToDocument,
  DEFAULT_THEME_ID,
  isThemeId,
} from './data/themes';
import {
  checkUserSessionOnSheets,
  claimUserSessionOnSheets,
  clearGoogleSheetsConfig,
  generateSessionToken,
  getDeviceSessionLabel,
  loadGoogleSheetsConfig,
  pullDatabaseFromGoogleSheets,
  pushDatabaseToGoogleSheets,
  releaseUserSessionOnSheets,
  saveGoogleSheetsConfig,
  testGoogleSheetsConnection,
  validateWebAppUrl,
  verifyAccountPassword,
} from './services/googleSheetsSync';
import { LoginView } from './components/LoginView';
import { LayoutShell } from './components/LayoutShell';
import {
  AbsenPage,
  HomePage,
  MengajarPage,
  ProfilPage,
} from './components/DashboardPages';
import {
  LaporanHubPage,
  LaporanKehadiranPage,
  LaporanMengajarPage,
  LaporanSiswaPage,
  MonitorKelasPage,
} from './components/ReportPages';
import { AdminMasterPage } from './components/AdminMasterPage';
import {
  KategoriPenilaianPage,
  PenilaianAkademikPage,
  PenilaianSikapPage,
  SavePenilaianBulkPayload,
} from './components/PenilaianPage';
import { JadwalGuruPage } from './components/JadwalGuruPage';
import { LegerPenilaianPage } from './components/LegerPenilaianPage';
import { ThemePickerModal } from './components/ThemePickerModal';

const STORAGE_KEY_DB = 'absensi_jurnal_db_v2';
const STORAGE_KEY_USER = 'absensi_jurnal_user_id_v1';
const STORAGE_KEY_THEME = 'color_theme';
const STORAGE_KEY_ACTIVE_SESSIONS = 'absensi_jurnal_active_sessions_v1';
const SESSION_KEY_TAB_ID = 'absensi_jurnal_tab_id_v1';
const SESSION_KEY_TOKEN = 'absensi_jurnal_session_token_v1';
const SESSION_KEY_KICKED = 'absensi_jurnal_kicked_v1';
const SESSION_BROADCAST_CHANNEL = 'absensi_jurnal_session_channel_v1';

interface LocalActiveSessionEntry {
  token: string;
  tabId: string;
  loginAt: string;
}

function getOrCreateTabId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY_TAB_ID);
    if (existing) return existing;
    const created = `tab_${generateSessionToken()}`;
    sessionStorage.setItem(SESSION_KEY_TAB_ID, created);
    return created;
  } catch {
    return `tab_${generateSessionToken()}`;
  }
}

function readActiveSessionsMap(): Record<string, LocalActiveSessionEntry> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ACTIVE_SESSIONS);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LocalActiveSessionEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeActiveSessionEntry(
  userId: number,
  entry: LocalActiveSessionEntry | null
): void {
  try {
    const map = readActiveSessionsMap();
    if (entry) {
      map[String(userId)] = entry;
    } else {
      delete map[String(userId)];
    }
    localStorage.setItem(STORAGE_KEY_ACTIVE_SESSIONS, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export default function App() {
  const [db, setDb] = useState<AppDatabase>(() => {
    const initial = createInitialDatabase();
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DB);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<AppDatabase>;
        return {
          ...initial,
          ...parsed,
          sekolah: {
            ...initial.sekolah,
            ...(parsed.sekolah ?? {}),
            jam_masuk_sekolah:
              parsed.sekolah?.jam_masuk_sekolah ||
              initial.sekolah.jam_masuk_sekolah,
            jam_pulang_sekolah:
              parsed.sekolah?.jam_pulang_sekolah ||
              initial.sekolah.jam_pulang_sekolah,
          },
          users:
            Array.isArray(parsed.users) && parsed.users.length > 0
              ? parsed.users.map((u) => ({
                  ...u,
                  hari_kerja:
                    Array.isArray(u.hari_kerja) && u.hari_kerja.length > 0
                      ? u.hari_kerja
                      : [...DEFAULT_HARI_KERJA],
                }))
              : initial.users,
          penilaian: Array.isArray(parsed.penilaian)
            ? parsed.penilaian
            : initial.penilaian,
          kategoriPenilaian:
            Array.isArray(parsed.kategoriPenilaian) &&
            parsed.kategoriPenilaian.length > 0
              ? parsed.kategoriPenilaian
              : initial.kategoriPenilaian,
        };
      }
    } catch {
      // ignore storage errors
    }
    return initial;
  });

  const [currentUserId, setCurrentUserId] = useState<number | null>(() => {
    try {
      if (sessionStorage.getItem(SESSION_KEY_KICKED) === '1') {
        return null;
      }
      const saved = localStorage.getItem(STORAGE_KEY_USER);
      return saved ? Number(saved) : null;
    } catch {
      return null;
    }
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return document.documentElement.classList.contains('dark');
  });

  const [colorTheme, setColorTheme] = useState<ThemeId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_THEME);
      if (isThemeId(saved)) return saved;
    } catch {
      // ignore
    }
    return DEFAULT_THEME_ID;
  });

  const [themeModalOpen, setThemeModalOpen] = useState(false);

  const [route, setRoute] = useState<PageRoute>('home');
  const [adminTab, setAdminTab] = useState<AdminTab>('lokasi');
  const [selectedJadwalId, setSelectedJadwalId] = useState<number | undefined>();
  const [flash, setFlash] = useState<{
    type: 'success' | 'error' | 'warning';
    message: string;
  } | null>(null);

  const [sheetsConfig, setSheetsConfig] = useState<GoogleSheetsConfig>(() =>
    loadGoogleSheetsConfig()
  );
  const [sheetsBusy, setSheetsBusy] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const isFirstDbEffectRef = useRef(true);
  const skipNextAutoPushRef = useRef(false);
  const didInitialPullRef = useRef(false);
  const initialPullPromiseRef = useRef<Promise<AppDatabase | null> | null>(null);
  const tabIdRef = useRef<string>(getOrCreateTabId());
  const sessionTokenRef = useRef<string | null>(null);
  const claimInFlightRef = useRef<Promise<void> | null>(null);
  const skipNextLocalStorageClearRef = useRef(false);

  const updateSheetsConfig = useCallback(
    (updater: (prev: GoogleSheetsConfig) => GoogleSheetsConfig) => {
      setSheetsConfig((prev) => {
        const next = updater(prev);
        saveGoogleSheetsConfig(next);
        return next;
      });
    },
    []
  );

  const applyPulledDatabase = useCallback((pulled: AppDatabase) => {
    skipNextAutoPushRef.current = true;
    setDb(pulled);
    setCurrentUserId((prevId) => {
      if (prevId === null) return null;
      const stillValid = pulled.users.some(
        (u) => u.id === prevId && u.status_aktif
      );
      return stillValid ? prevId : null;
    });
  }, []);

  useEffect(() => {
    applyThemeToDocument(colorTheme, darkMode);
  }, [colorTheme, darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_DB, JSON.stringify(db));
    } catch {
      // ignore
    }
  }, [db]);

  useEffect(() => {
    try {
      if (currentUserId !== null) {
        localStorage.setItem(STORAGE_KEY_USER, String(currentUserId));
      } else if (skipNextLocalStorageClearRef.current) {
        skipNextLocalStorageClearRef.current = false;
      } else {
        localStorage.removeItem(STORAGE_KEY_USER);
      }
    } catch {
      // ignore
    }
  }, [currentUserId]);

  const forceAutoLogout = useCallback((reason: string) => {
    sessionTokenRef.current = null;
    skipNextLocalStorageClearRef.current = true;
    try {
      sessionStorage.setItem(SESSION_KEY_KICKED, '1');
      sessionStorage.removeItem(SESSION_KEY_TOKEN);
    } catch {
      // ignore
    }
    setCurrentUserId(null);
    setRoute('home');
    setFlash(null);
    setSessionNotice(reason);
  }, []);

  // Inisialisasi & pantau sesi tunggal antar tab browser
  useEffect(() => {
    if (currentUserId === null) {
      sessionTokenRef.current = null;
      return;
    }

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(SESSION_BROADCAST_CHANNEL);
      }
    } catch {
      channel = null;
    }

    if (!sessionTokenRef.current) {
      let storedTabToken: string | null = null;
      try {
        storedTabToken = sessionStorage.getItem(SESSION_KEY_TOKEN);
      } catch {
        storedTabToken = null;
      }

      if (storedTabToken) {
        sessionTokenRef.current = storedTabToken;
      } else {
        const existingMap = readActiveSessionsMap();
        const adoptedToken =
          existingMap[String(currentUserId)]?.token || generateSessionToken();
        sessionTokenRef.current = adoptedToken;
        try {
          sessionStorage.setItem(SESSION_KEY_TOKEN, adoptedToken);
        } catch {
          // ignore
        }
        const entry: LocalActiveSessionEntry = {
          token: adoptedToken,
          tabId: tabIdRef.current,
          loginAt: new Date().toISOString(),
        };
        writeActiveSessionEntry(currentUserId, entry);
        channel?.postMessage({
          type: 'CLAIM_SESSION',
          userId: currentUserId,
          token: adoptedToken,
          tabId: tabIdRef.current,
        });
      }
    }

    const handleIncomingMessage = (msg: {
      type?: string;
      userId?: number;
      token?: string;
      tabId?: string;
    }) => {
      if (!msg || msg.userId !== currentUserId) return;
      if (msg.type === 'CLAIM_SESSION') {
        if (
          msg.tabId !== tabIdRef.current ||
          (msg.token && sessionTokenRef.current && msg.token !== sessionTokenRef.current)
        ) {
          forceAutoLogout(
            'Anda telah logout otomatis karena akun yang sama dibuka di tab atau browser lain.'
          );
        }
      } else if (msg.type === 'MANUAL_LOGOUT' && msg.tabId !== tabIdRef.current) {
        forceAutoLogout('Sesi Anda telah keluar karena akun ini melakukan logout.');
      }
    };

    if (channel) {
      channel.onmessage = (event) => {
        handleIncomingMessage(event.data || {});
      };
    }

    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY_ACTIVE_SESSIONS) return;
      const map = readActiveSessionsMap();
      const entry = map[String(currentUserId)];
      if (!entry) return;
      if (
        entry.tabId !== tabIdRef.current ||
        (sessionTokenRef.current && entry.token !== sessionTokenRef.current)
      ) {
        forceAutoLogout(
          'Anda telah logout otomatis karena akun yang sama digunakan di tab atau browser lain.'
        );
      }
    };

    window.addEventListener('storage', handleStorageEvent);

    return () => {
      window.removeEventListener('storage', handleStorageEvent);
      channel?.close();
    };
  }, [currentUserId, forceAutoLogout]);

  // Pantau sesi aktif lintas perangkat melalui Google Sheets
  useEffect(() => {
    const targetUrl = sheetsConfig.webAppUrl.trim();
    if (currentUserId === null || !targetUrl) return;

    let cancelled = false;
    let checking = false;

    const verifyRemoteSession = async () => {
      if (cancelled || checking) return;
      if (claimInFlightRef.current) {
        await claimInFlightRef.current;
      }
      const token = sessionTokenRef.current;
      if (cancelled || !token) return;

      checking = true;
      try {
        const res = await checkUserSessionOnSheets(
          targetUrl,
          sheetsConfig.syncKey,
          currentUserId,
          token
        );
        if (!cancelled && res.supported && !res.valid) {
          const devNote = res.activeDevice ? ` (${res.activeDevice})` : '';
          forceAutoLogout(
            `Anda telah logout otomatis karena akun yang sama login di perangkat lain${devNote}.`
          );
        }
      } finally {
        checking = false;
      }
    };

    void verifyRemoteSession();

    const intervalId = window.setInterval(() => {
      void verifyRemoteSession();
    }, 12000);

    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void verifyRemoteSession();
      }
    };

    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    };
  }, [
    currentUserId,
    sheetsConfig.webAppUrl,
    sheetsConfig.syncKey,
    forceAutoLogout,
  ]);

  // Auto-Pull dari Google Sheets saat aplikasi pertama kali dibuka
  useEffect(() => {
    if (didInitialPullRef.current) return;
    didInitialPullRef.current = true;

    const targetUrl = sheetsConfig.webAppUrl.trim();
    if (!targetUrl || !sheetsConfig.autoPullOnOpen) return;

    let cancelled = false;
    let completed = false;
    setSheetsBusy(true);
    const pullPromise = pullDatabaseFromGoogleSheets(
      targetUrl,
      sheetsConfig.syncKey
    )
      .then(({ db: pulledDb, meta }) => {
        completed = true;
        if (cancelled) return null;
        applyPulledDatabase(pulledDb);
        updateSheetsConfig((prev) => ({
          ...prev,
          spreadsheetName: meta.spreadsheetName || prev.spreadsheetName,
          spreadsheetUrl: meta.spreadsheetUrl || prev.spreadsheetUrl,
          lastSyncAt: meta.syncedAt,
          lastSyncDirection: 'pull',
          lastSyncError: null,
        }));
        return pulledDb;
      })
      .catch((err) => {
        completed = true;
        if (cancelled) return null;
        const message =
          err instanceof Error
            ? err.message
            : 'Gagal menarik data awal dari Google Sheets.';
        updateSheetsConfig((prev) => ({
          ...prev,
          lastSyncError: message,
        }));
        return null;
      })
      .finally(() => {
        if (initialPullPromiseRef.current === pullPromise) {
          initialPullPromiseRef.current = null;
        }
        if (!cancelled) setSheetsBusy(false);
      });

    initialPullPromiseRef.current = pullPromise;

    return () => {
      cancelled = true;
      if (!completed) {
        didInitialPullRef.current = false;
      }
    };
  }, [
    applyPulledDatabase,
    sheetsConfig.autoPullOnOpen,
    sheetsConfig.syncKey,
    sheetsConfig.webAppUrl,
    updateSheetsConfig,
  ]);

  // Auto-Push perubahan database ke Google Sheets (debounce 1.2 detik)
  useEffect(() => {
    if (isFirstDbEffectRef.current) {
      isFirstDbEffectRef.current = false;
      return;
    }
    if (skipNextAutoPushRef.current) {
      skipNextAutoPushRef.current = false;
      return;
    }
    const targetUrl = sheetsConfig.webAppUrl.trim();
    if (!targetUrl || !sheetsConfig.autoSyncOnChange) return;

    const timer = window.setTimeout(() => {
      setSheetsBusy(true);
      pushDatabaseToGoogleSheets(targetUrl, sheetsConfig.syncKey, db)
        .then((meta) => {
          updateSheetsConfig((prev) => ({
            ...prev,
            spreadsheetName: meta.spreadsheetName || prev.spreadsheetName,
            spreadsheetUrl: meta.spreadsheetUrl || prev.spreadsheetUrl,
            lastSyncAt: meta.syncedAt,
            lastSyncDirection: 'push',
            lastSyncError: null,
          }));
        })
        .catch((err) => {
          const message =
            err instanceof Error
              ? err.message
              : 'Gagal menyinkronkan perubahan ke Google Sheets.';
          updateSheetsConfig((prev) => ({
            ...prev,
            lastSyncError: message,
          }));
          setFlash({
            type: 'warning',
            message: `Auto-Sync Google Sheets gagal: ${message}`,
          });
        })
        .finally(() => {
          setSheetsBusy(false);
        });
    }, 1200);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    db,
    sheetsConfig.autoSyncOnChange,
    sheetsConfig.syncKey,
    sheetsConfig.webAppUrl,
    updateSheetsConfig,
  ]);

  const setDarkModeValue = (next: boolean) => {
    setDarkMode(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('theme', next ? 'dark' : 'light');
    } catch {
      // ignore
    }
  };

  const toggleDarkMode = () => {
    setDarkModeValue(!darkMode);
  };

  const handleSelectColorTheme = (nextTheme: ThemeId) => {
    setColorTheme(nextTheme);
    try {
      localStorage.setItem(STORAGE_KEY_THEME, nextTheme);
    } catch {
      // ignore
    }
  };

  const currentUser =
    currentUserId !== null
      ? db.users.find((u) => u.id === currentUserId && u.status_aktif) ?? null
      : null;

  const handleLogin = async (
    identitas: string,
    password: string
  ): Promise<string | null> => {
    let activeUsers = db.users;
    if (initialPullPromiseRef.current) {
      const pulled = await initialPullPromiseRef.current;
      if (pulled && pulled.users.length > 0) {
        activeUsers = pulled.users;
      }
    }
    const found = activeUsers.find(
      (u) => u.no_hp === identitas || u.nip === identitas
    );
    if (!found) {
      return 'No. HP / NIP atau password yang Anda masukkan salah.';
    }
    const validPassword = await verifyAccountPassword(password, found.password);
    if (!validPassword) {
      return 'No. HP / NIP atau password yang Anda masukkan salah.';
    }
    if (!found.status_aktif) {
      return 'Akun Anda berstatus non-aktif. Hubungi Administrator sekolah.';
    }
    const nextToken = generateSessionToken();
    sessionTokenRef.current = nextToken;
    skipNextLocalStorageClearRef.current = false;
    setSessionNotice(null);

    try {
      sessionStorage.removeItem(SESSION_KEY_KICKED);
      sessionStorage.setItem(SESSION_KEY_TOKEN, nextToken);
    } catch {
      // ignore
    }

    writeActiveSessionEntry(found.id, {
      token: nextToken,
      tabId: tabIdRef.current,
      loginAt: new Date().toISOString(),
    });

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(SESSION_BROADCAST_CHANNEL);
        ch.postMessage({
          type: 'CLAIM_SESSION',
          userId: found.id,
          token: nextToken,
          tabId: tabIdRef.current,
        });
        ch.close();
      }
    } catch {
      // ignore
    }

    const targetUrl = sheetsConfig.webAppUrl.trim();
    if (targetUrl) {
      const claimPromise = claimUserSessionOnSheets(
        targetUrl,
        sheetsConfig.syncKey,
        found.id,
        nextToken,
        getDeviceSessionLabel()
      )
        .then(() => undefined)
        .finally(() => {
          if (claimInFlightRef.current === claimPromise) {
            claimInFlightRef.current = null;
          }
        });
      claimInFlightRef.current = claimPromise;
    }

    setCurrentUserId(found.id);
    setRoute('home');
    setFlash({
      type: 'success',
      message: `Selamat datang kembali, ${found.nama_lengkap}.`,
    });
    return null;
  };

  const handleLogout = () => {
    const uid = currentUserId;
    const tok = sessionTokenRef.current;
    sessionTokenRef.current = null;
    skipNextLocalStorageClearRef.current = false;

    try {
      sessionStorage.removeItem(SESSION_KEY_TOKEN);
      sessionStorage.removeItem(SESSION_KEY_KICKED);
    } catch {
      // ignore
    }

    if (uid !== null) {
      writeActiveSessionEntry(uid, null);
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel(SESSION_BROADCAST_CHANNEL);
          ch.postMessage({
            type: 'MANUAL_LOGOUT',
            userId: uid,
            tabId: tabIdRef.current,
          });
          ch.close();
        }
      } catch {
        // ignore
      }
      const targetUrl = sheetsConfig.webAppUrl.trim();
      if (targetUrl && tok) {
        void releaseUserSessionOnSheets(
          targetUrl,
          sheetsConfig.syncKey,
          uid,
          tok
        );
      }
    }

    setSessionNotice(null);
    setCurrentUserId(null);
    setRoute('home');
    setFlash(null);
  };

  const handleConnectAndPullSheets = async (
    url: string,
    key: string
  ): Promise<{ ok: boolean; message: string }> => {
    const trimmedUrl = url.trim();
    const trimmedKey = key.trim();
    const validationErr = validateWebAppUrl(trimmedUrl);
    if (validationErr) {
      return { ok: false, message: validationErr };
    }
    setSheetsBusy(true);
    try {
      const { db: pulledDb, meta } = await pullDatabaseFromGoogleSheets(
        trimmedUrl,
        trimmedKey
      );
      applyPulledDatabase(pulledDb);
      updateSheetsConfig((prev) => ({
        ...prev,
        webAppUrl: trimmedUrl,
        syncKey: trimmedKey,
        spreadsheetName: meta.spreadsheetName || prev.spreadsheetName,
        spreadsheetUrl: meta.spreadsheetUrl || prev.spreadsheetUrl,
        lastSyncAt: meta.syncedAt,
        lastSyncDirection: 'pull',
        lastSyncError: null,
      }));
      return {
        ok: true,
        message: `Berhasil terhubung dan menarik ${pulledDb.users.length} pengguna serta ${pulledDb.siswa.length} siswa dari "${meta.spreadsheetName}".`,
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke Web App Google Apps Script.';
      updateSheetsConfig((prev) => ({
        ...prev,
        lastSyncError: msg,
      }));
      return { ok: false, message: msg };
    } finally {
      setSheetsBusy(false);
    }
  };

  const handleConnectAndPushSheets = async (
    url: string,
    key: string
  ): Promise<{ ok: boolean; message: string }> => {
    const trimmedUrl = url.trim();
    const trimmedKey = key.trim();
    const validationErr = validateWebAppUrl(trimmedUrl);
    if (validationErr) {
      return { ok: false, message: validationErr };
    }
    setSheetsBusy(true);
    try {
      const meta = await pushDatabaseToGoogleSheets(trimmedUrl, trimmedKey, db);
      updateSheetsConfig((prev) => ({
        ...prev,
        webAppUrl: trimmedUrl,
        syncKey: trimmedKey,
        spreadsheetName: meta.spreadsheetName || prev.spreadsheetName,
        spreadsheetUrl: meta.spreadsheetUrl || prev.spreadsheetUrl,
        lastSyncAt: meta.syncedAt,
        lastSyncDirection: 'push',
        lastSyncError: null,
      }));
      return {
        ok: true,
        message: `Data lokal berhasil dikirim (Push) ke "${meta.spreadsheetName}".`,
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengirim data ke Web App Google Apps Script.';
      updateSheetsConfig((prev) => ({
        ...prev,
        lastSyncError: msg,
      }));
      return { ok: false, message: msg };
    } finally {
      setSheetsBusy(false);
    }
  };

  const handleSaveSheetsConfig = (
    cfg: Pick<
      GoogleSheetsConfig,
      'webAppUrl' | 'syncKey' | 'autoSyncOnChange' | 'autoPullOnOpen'
    >
  ) => {
    const cleanUrl = cfg.webAppUrl.trim();
    if (cleanUrl) {
      const validationErr = validateWebAppUrl(cleanUrl);
      if (validationErr) {
        setFlash({ type: 'error', message: validationErr });
        return;
      }
    }
    updateSheetsConfig((prev) => ({
      ...prev,
      webAppUrl: cleanUrl,
      syncKey: cfg.syncKey.trim(),
      autoPullOnOpen: cfg.autoPullOnOpen,
      autoSyncOnChange: cfg.autoSyncOnChange,
      lastSyncError: null,
    }));
    setFlash({
      type: 'success',
      message: cleanUrl
        ? 'Pengaturan koneksi Google Sheets Web App URL berhasil disimpan.'
        : 'URL dikosongkan. Sinkronisasi Google Sheets dinonaktifkan.',
    });
  };

  const handleTestSheetsConnection = async (url: string, key: string) => {
    const cleanUrl = url.trim();
    const cleanKey = key.trim();
    setSheetsBusy(true);
    try {
      const meta = await testGoogleSheetsConnection(cleanUrl, cleanKey);
      updateSheetsConfig((prev) => ({
        ...prev,
        webAppUrl: cleanUrl,
        syncKey: cleanKey,
        spreadsheetName: meta.spreadsheetName || prev.spreadsheetName,
        spreadsheetUrl: meta.spreadsheetUrl || prev.spreadsheetUrl,
        lastSyncError: null,
      }));
      const countUsers = meta.counts?.users ?? 0;
      const countSiswa = meta.counts?.siswa ?? 0;
      setFlash({
        type: 'success',
        message: `Koneksi ke "${meta.spreadsheetName}" berhasil! Terbaca ${countUsers} akun pengguna dan ${countSiswa} siswa di spreadsheet.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Uji koneksi Google Sheets gagal.';
      updateSheetsConfig((prev) => ({ ...prev, lastSyncError: msg }));
      setFlash({ type: 'error', message: msg });
    } finally {
      setSheetsBusy(false);
    }
  };

  const handlePullFromSheets = async (
    urlOverride?: string,
    keyOverride?: string
  ) => {
    const targetUrl = (urlOverride ?? sheetsConfig.webAppUrl).trim();
    const targetKey = (keyOverride ?? sheetsConfig.syncKey).trim();
    const res = await handleConnectAndPullSheets(targetUrl, targetKey);
    setFlash({
      type: res.ok ? 'success' : 'error',
      message: res.message,
    });
  };

  const handlePushToSheets = async (
    urlOverride?: string,
    keyOverride?: string
  ) => {
    const targetUrl = (urlOverride ?? sheetsConfig.webAppUrl).trim();
    const targetKey = (keyOverride ?? sheetsConfig.syncKey).trim();
    const validationErr = validateWebAppUrl(targetUrl);
    if (validationErr) {
      setFlash({ type: 'error', message: validationErr });
      return;
    }
    setSheetsBusy(true);
    try {
      const meta = await pushDatabaseToGoogleSheets(targetUrl, targetKey, db);
      updateSheetsConfig((prev) => ({
        ...prev,
        webAppUrl: targetUrl,
        syncKey: targetKey,
        spreadsheetName: meta.spreadsheetName || prev.spreadsheetName,
        spreadsheetUrl: meta.spreadsheetUrl || prev.spreadsheetUrl,
        lastSyncAt: meta.syncedAt,
        lastSyncDirection: 'push',
        lastSyncError: null,
      }));
      setFlash({
        type: 'success',
        message: `Seluruh data aplikasi berhasil dikirim (Push) ke Google Sheets "${meta.spreadsheetName}".`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengirim data ke Google Sheets.';
      updateSheetsConfig((prev) => ({ ...prev, lastSyncError: msg }));
      setFlash({ type: 'error', message: msg });
    } finally {
      setSheetsBusy(false);
    }
  };

  const handleDisconnectSheets = () => {
    const reset = clearGoogleSheetsConfig();
    setSheetsConfig(reset);
    setFlash({
      type: 'success',
      message:
        'Koneksi Google Sheets diputuskan. Aplikasi kembali menggunakan penyimpanan lokal.',
    });
  };

  const navigate = (
    nextRoute: PageRoute,
    nextAdminTab?: AdminTab,
    jadwalId?: number
  ) => {
    if (nextRoute === 'admin_master' && currentUser?.role !== 'admin') {
      setFlash({
        type: 'error',
        message:
          'Akses ditolak: Pengaturan Lokasi & Radius, Data Siswa, dan Data Guru hanya diperbolehkan untuk Administrator.',
      });
      return;
    }
    setRoute(nextRoute);
    if (nextAdminTab) setAdminTab(nextAdminTab);
    if (jadwalId !== undefined) setSelectedJadwalId(jadwalId);
    setFlash(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!currentUser) {
    return (
      <>
        <LoginView
          sekolah={db.sekolah}
          darkMode={darkMode}
          sheetsConfig={sheetsConfig}
          sheetsBusy={sheetsBusy}
          sessionNotice={sessionNotice}
          onDismissSessionNotice={() => setSessionNotice(null)}
          onToggleDarkMode={toggleDarkMode}
          onOpenThemeModal={() => setThemeModalOpen(true)}
          onConnectAndPullSheets={handleConnectAndPullSheets}
          onConnectAndPushSheets={handleConnectAndPushSheets}
          onLogin={handleLogin}
        />
        <ThemePickerModal
          open={themeModalOpen}
          onClose={() => setThemeModalOpen(false)}
          colorTheme={colorTheme}
          darkMode={darkMode}
          onSelectTheme={handleSelectColorTheme}
          onSetDarkMode={setDarkModeValue}
        />
      </>
    );
  }

  const handleRecordAttendance = (
    aksi: 'masuk' | 'pulang',
    lat: number,
    lng: number
  ) => {
    const jarak = haversineDistanceMeters(
      lat,
      lng,
      db.sekolah.latitude,
      db.sekolah.longitude
    );
    if (jarak > db.sekolah.radius_meter) {
      return {
        ok: false,
        message: `Di luar radius sekolah! Jarak Anda ${jarak.toFixed(
          1
        )} meter (batas maksimal ${db.sekolah.radius_meter} meter).`,
      };
    }

    const today = todayIso();
    const hm = new Date().toTimeString().slice(0, 5);
    const existing = db.absensiGuru.find(
      (a) => a.guru_id === currentUser.id && a.tanggal === today
    );

    if (aksi === 'masuk') {
      if (existing?.jam_masuk) {
        return {
          ok: false,
          message: `Anda sudah melakukan absen masuk hari ini pukul ${existing.jam_masuk}.`,
        };
      }
      setDb((prev) => ({
        ...prev,
        absensiGuru: existing
          ? prev.absensiGuru.map((a) =>
              a.id === existing.id
                ? {
                    ...a,
                    jam_masuk: hm,
                    status: 'Hadir',
                    lat_masuk: lat,
                    lng_masuk: lng,
                  }
                : a
            )
          : [
              ...prev.absensiGuru,
              {
                id: Math.max(0, ...prev.absensiGuru.map((x) => x.id)) + 1,
                guru_id: currentUser.id,
                tanggal: today,
                jam_masuk: hm,
                jam_pulang: null,
                status: 'Hadir',
                keterangan: null,
                lat_masuk: lat,
                lng_masuk: lng,
              },
            ],
      }));
      return {
        ok: true,
        message: `Absen masuk berhasil dicatat pukul ${hm} WIB (jarak ${jarak.toFixed(
          1
        )} m).`,
      };
    }

    if (!existing?.jam_masuk) {
      return { ok: false, message: 'Anda belum melakukan absen masuk.' };
    }
    if (existing.jam_pulang) {
      return {
        ok: false,
        message: `Anda sudah melakukan absen pulang pukul ${existing.jam_pulang}.`,
      };
    }
    setDb((prev) => ({
      ...prev,
      absensiGuru: prev.absensiGuru.map((a) =>
        a.id === existing.id ? { ...a, jam_pulang: hm } : a
      ),
    }));
    return {
      ok: true,
      message: `Absen pulang berhasil dicatat pukul ${hm} WIB (jarak ${jarak.toFixed(
        1
      )} m).`,
    };
  };

  const handleSaveJurnalTerpadu = (payload: {
    jadwalId: number;
    statusMengajar: TeachingStatus;
    materi: string;
    catatan: string;
    absensiSiswa: Record<number, StudentAttendanceCode>;
  }) => {
    const today = todayIso();
    const jadwal = db.jadwal.find((j) => j.id === payload.jadwalId);
    if (!jadwal) return;

    setDb((prev) => {
      const existing = prev.jurnal.find(
        (j) => j.jadwal_id === payload.jadwalId && j.tanggal === today
      );
      const jurnalId = existing
        ? existing.id
        : Math.max(0, ...prev.jurnal.map((x) => x.id)) + 1;

      const nextJurnal = existing
        ? prev.jurnal.map((j) =>
            j.id === existing.id
              ? {
                  ...j,
                  status_mengajar: payload.statusMengajar,
                  materi: payload.materi,
                  catatan: payload.catatan,
                }
              : j
          )
        : [
            ...prev.jurnal,
            {
              id: jurnalId,
              jadwal_id: jadwal.id,
              guru_id: jadwal.guru_id,
              kelas_id: jadwal.kelas_id,
              mapel_id: jadwal.mapel_id,
              tanggal: today,
              status_mengajar: payload.statusMengajar,
              materi: payload.materi,
              catatan: payload.catatan,
            },
          ];

      const otherAbsen = prev.absensiSiswa.filter(
        (a) => a.jurnal_id !== jurnalId
      );
      let nextAbsId = Math.max(0, ...prev.absensiSiswa.map((x) => x.id)) + 1;
      const newAbsen = Object.entries(payload.absensiSiswa).map(
        ([sid, status]) => ({
          id: nextAbsId++,
          jurnal_id: jurnalId,
          siswa_id: Number(sid),
          status,
        })
      );

      return {
        ...prev,
        jurnal: nextJurnal,
        absensiSiswa: [...otherAbsen, ...newAbsen],
      };
    });

    setFlash({
      type: 'success',
      message:
        'Jurnal mengajar dan absensi siswa berhasil disimpan dalam satu transaksi.',
    });
  };

  const handleUpdateJurnalTerpadu = (payload: {
    jurnalId: number;
    statusMengajar: TeachingStatus;
    materi: string;
    catatan: string;
    absensiSiswa: Record<number, StudentAttendanceCode>;
  }) => {
    setDb((prev) => {
      const nextJurnal = prev.jurnal.map((j) =>
        j.id === payload.jurnalId
          ? {
              ...j,
              status_mengajar: payload.statusMengajar,
              materi: payload.materi,
              catatan: payload.catatan,
            }
          : j
      );
      const otherAbsen = prev.absensiSiswa.filter(
        (a) => a.jurnal_id !== payload.jurnalId
      );
      let nextAbsId = Math.max(0, ...prev.absensiSiswa.map((x) => x.id)) + 1;
      const newAbsen = Object.entries(payload.absensiSiswa).map(
        ([sid, status]) => ({
          id: nextAbsId++,
          jurnal_id: payload.jurnalId,
          siswa_id: Number(sid),
          status,
        })
      );
      return {
        ...prev,
        jurnal: nextJurnal,
        absensiSiswa: [...otherAbsen, ...newAbsen],
      };
    });
    setFlash({
      type: 'success',
      message: 'Jurnal mengajar dan absensi siswa berhasil diperbarui.',
    });
  };

  return (
    <>
    <LayoutShell
      user={currentUser}
      sekolah={db.sekolah}
      route={route}
      adminTab={adminTab}
      darkMode={darkMode}
      colorTheme={colorTheme}
      sheetsConnected={Boolean(sheetsConfig.webAppUrl)}
      sheetsBusy={sheetsBusy}
      onSyncSheets={() => handlePullFromSheets()}
      onToggleDarkMode={toggleDarkMode}
      onOpenThemeModal={() => setThemeModalOpen(true)}
      onNavigate={navigate}
      onLogout={handleLogout}
      flash={flash}
      onDismissFlash={() => setFlash(null)}
    >
      {route === 'home' && (
        <HomePage
          db={db}
          user={currentUser}
          darkMode={darkMode}
          onToggleDarkMode={toggleDarkMode}
          onOpenThemeModal={() => setThemeModalOpen(true)}
          onNavigate={navigate}
        />
      )}

      {route === 'absen' && (
        <AbsenPage
          db={db}
          user={currentUser}
          onRecordAttendance={handleRecordAttendance}
        />
      )}

      {route === 'mengajar' && (
        <MengajarPage
          db={db}
          user={currentUser}
          initialJadwalId={selectedJadwalId}
          onSaveJurnalTerpadu={handleSaveJurnalTerpadu}
        />
      )}

      {route === 'penilaian_akademik' && (
        <PenilaianAkademikPage
          db={db}
          user={currentUser}
          onSaveBulk={(payload: SavePenilaianBulkPayload) => {
            if (currentUser.role !== 'admin') {
              const allowed = db.jadwal.some(
                (j) =>
                  j.guru_id === currentUser.id &&
                  j.kelas_id === payload.kelas_id &&
                  j.mapel_id === payload.mapel_id
              );
              if (!allowed) {
                setFlash({
                  type: 'error',
                  message:
                    'Akses ditolak: Anda hanya diperbolehkan mengentri nilai pada kelas dan mata pelajaran sesuai jadwal mengajar Anda.',
                });
                return;
              }
            }
            setDb((prev) => {
              let nextId = Math.max(0, ...prev.penilaian.map((x) => x.id)) + 1;
              const added = payload.entries.map((e) => ({
                id: nextId++,
                guru_id: currentUser.id,
                kelas_id: payload.kelas_id,
                mapel_id: payload.mapel_id,
                siswa_id: e.siswa_id,
                kategori: payload.kategori,
                jenis_penilaian: payload.jenis_penilaian,
                judul_penilaian: payload.judul_penilaian,
                tanggal: payload.tanggal,
                nilai_angka: e.nilai_angka,
                predikat_sikap: e.predikat_sikap,
                catatan: e.catatan,
              }));
              return { ...prev, penilaian: [...prev.penilaian, ...added] };
            });
            setFlash({
              type: 'success',
              message: `Berhasil menyimpan ${payload.entries.length} nilai ${payload.jenis_penilaian} (${payload.judul_penilaian}).`,
            });
          }}
          onDeletePenilaian={(id) => {
            setDb((prev) => ({
              ...prev,
              penilaian: prev.penilaian.filter(
                (p) =>
                  !(
                    p.id === id &&
                    (currentUser.role === 'admin' || p.guru_id === currentUser.id)
                  )
              ),
            }));
            setFlash({
              type: 'success',
              message: 'Data nilai akademik berhasil dihapus.',
            });
          }}
          onOpenKategori={() => navigate('kategori_penilaian')}
          onOpenSikap={() => navigate('penilaian_sikap')}
        />
      )}

      {route === 'penilaian_sikap' && (
        <PenilaianSikapPage
          db={db}
          user={currentUser}
          onSaveBulk={(payload: SavePenilaianBulkPayload) => {
            if (currentUser.role !== 'admin') {
              const allowed = db.jadwal.some(
                (j) =>
                  j.guru_id === currentUser.id &&
                  j.kelas_id === payload.kelas_id &&
                  j.mapel_id === payload.mapel_id
              );
              if (!allowed) {
                setFlash({
                  type: 'error',
                  message:
                    'Akses ditolak: Anda hanya diperbolehkan mengentri penilaian sikap pada kelas dan mata pelajaran sesuai jadwal mengajar Anda.',
                });
                return;
              }
            }
            setDb((prev) => {
              let nextId = Math.max(0, ...prev.penilaian.map((x) => x.id)) + 1;
              const added = payload.entries.map((e) => ({
                id: nextId++,
                guru_id: currentUser.id,
                kelas_id: payload.kelas_id,
                mapel_id: payload.mapel_id,
                siswa_id: e.siswa_id,
                kategori: payload.kategori,
                jenis_penilaian: payload.jenis_penilaian,
                judul_penilaian: payload.judul_penilaian,
                tanggal: payload.tanggal,
                nilai_angka: e.nilai_angka,
                predikat_sikap: e.predikat_sikap,
                catatan: e.catatan,
              }));
              return { ...prev, penilaian: [...prev.penilaian, ...added] };
            });
            setFlash({
              type: 'success',
              message: `Berhasil menyimpan ${payload.entries.length} data penilaian sikap (${payload.judul_penilaian}).`,
            });
          }}
          onDeletePenilaian={(id) => {
            setDb((prev) => ({
              ...prev,
              penilaian: prev.penilaian.filter(
                (p) =>
                  !(
                    p.id === id &&
                    (currentUser.role === 'admin' || p.guru_id === currentUser.id)
                  )
              ),
            }));
            setFlash({
              type: 'success',
              message: 'Data penilaian sikap berhasil dihapus.',
            });
          }}
          onOpenAkademik={() => navigate('penilaian_akademik')}
        />
      )}

      {route === 'kategori_penilaian' && (
        <KategoriPenilaianPage
          configs={db.kategoriPenilaian}
          onSaveConfigs={(next) => {
            const total =
              Math.round(
                next.reduce((acc, x) => acc + (Number(x.persentase) || 0), 0) *
                  100
              ) / 100;
            if (Math.abs(total - 100) > 0.01) {
              setFlash({
                type: 'error',
                message: `Total persentase kategori penilaian harus tepat 100% (saat ini ${total}%).`,
              });
              return;
            }
            setDb((prev) => ({ ...prev, kategoriPenilaian: next }));
            setFlash({
              type: 'success',
              message:
                'Bobot persentase kategori penilaian akademik berhasil diperbarui (Total 100%).',
            });
          }}
          onOpenAkademik={() => navigate('penilaian_akademik')}
        />
      )}

      {route === 'leger_penilaian' && (
        <LegerPenilaianPage
          db={db}
          user={currentUser}
          onBack={() => navigate('laporan')}
          onOpenAkademik={() => navigate('penilaian_akademik')}
          onOpenSikap={() => navigate('penilaian_sikap')}
        />
      )}

      {route === 'jadwal_guru' && (
        <JadwalGuruPage
          db={db}
          user={currentUser}
          onSaveJadwal={(data, editId) => {
            setDb((prev) => ({
              ...prev,
              jadwal: editId
                ? prev.jadwal.map((j) =>
                    j.id === editId && j.guru_id === currentUser.id
                      ? { ...j, ...data }
                      : j
                  )
                : [
                    ...prev.jadwal,
                    {
                      id: Math.max(0, ...prev.jadwal.map((x) => x.id)) + 1,
                      guru_id: currentUser.id,
                      ...data,
                    },
                  ],
            }));
            setFlash({
              type: 'success',
              message: editId
                ? 'Jadwal mengajar Anda berhasil diperbarui.'
                : 'Jadwal mengajar baru Anda berhasil ditambahkan.',
            });
          }}
          onDeleteJadwal={(id) => {
            if (db.jurnal.some((j) => j.jadwal_id === id)) {
              setFlash({
                type: 'warning',
                message:
                  'Jadwal tidak dapat dihapus karena sudah memiliki jurnal mengajar.',
              });
              return;
            }
            setDb((prev) => ({
              ...prev,
              jadwal: prev.jadwal.filter(
                (j) => !(j.id === id && j.guru_id === currentUser.id)
              ),
            }));
            setFlash({
              type: 'success',
              message: 'Jadwal mengajar Anda berhasil dihapus.',
            });
          }}
        />
      )}

      {route === 'laporan' && <LaporanHubPage onNavigate={navigate} />}

      {route === 'monitor_kelas' && (
        <MonitorKelasPage db={db} onBack={() => navigate('laporan')} />
      )}

      {route === 'laporan_kehadiran' && (
        <LaporanKehadiranPage
          db={db}
          user={currentUser}
          onBack={() => navigate('laporan')}
        />
      )}

      {route === 'laporan_mengajar' && (
        <LaporanMengajarPage
          db={db}
          user={currentUser}
          onBack={() => navigate('laporan')}
          onUpdateJurnalTerpadu={handleUpdateJurnalTerpadu}
        />
      )}

      {route === 'laporan_siswa' && (
        <LaporanSiswaPage db={db} onBack={() => navigate('laporan')} />
      )}

      {route === 'profil' && (
        <ProfilPage
          user={currentUser}
          colorTheme={colorTheme}
          darkMode={darkMode}
          onSelectColorTheme={handleSelectColorTheme}
          onSetDarkMode={setDarkModeValue}
          onUpdateBiodata={(data) => {
            setDb((prev) => ({
              ...prev,
              users: prev.users.map((u) =>
                u.id === currentUser.id ? { ...u, ...data } : u
              ),
            }));
            setFlash({
              type: 'success',
              message: 'Biodata profil Anda berhasil diperbarui.',
            });
          }}
          onChangePassword={(lama, baru, konf) => {
            if (lama !== currentUser.password) {
              return {
                ok: false,
                message: 'Password lama yang Anda masukkan tidak sesuai.',
              };
            }
            if (baru.length < 6) {
              return {
                ok: false,
                message: 'Password baru minimal 6 karakter.',
              };
            }
            if (baru !== konf) {
              return {
                ok: false,
                message: 'Konfirmasi password baru tidak cocok.',
              };
            }
            setDb((prev) => ({
              ...prev,
              users: prev.users.map((u) =>
                u.id === currentUser.id ? { ...u, password: baru } : u
              ),
            }));
            return {
              ok: true,
              message: 'Password Anda berhasil diperbarui.',
            };
          }}
          onLogout={handleLogout}
        />
      )}

      {route === 'admin_master' && (
        <AdminMasterPage
          db={db}
          user={currentUser}
          activeTab={adminTab}
          onChangeTab={setAdminTab}
          onBackHome={() => navigate('home')}
          onOpenJadwalSaya={() => navigate('jadwal_guru')}
          onUpdateSekolah={(s) => {
            setDb((prev) => ({ ...prev, sekolah: s }));
            setFlash({
              type: 'success',
              message: `Pengaturan lokasi, radius (${s.radius_meter} meter), serta jam sekolah (${s.jam_masuk_sekolah} - ${s.jam_pulang_sekolah}) berhasil diperbarui.`,
            });
          }}
          onSaveSiswa={(s, id) => {
            setDb((prev) => ({
              ...prev,
              siswa: id
                ? prev.siswa.map((x) => (x.id === id ? { ...x, ...s } : x))
                : [
                    ...prev.siswa,
                    {
                      ...s,
                      id: Math.max(0, ...prev.siswa.map((x) => x.id)) + 1,
                    },
                  ],
            }));
            setFlash({
              type: 'success',
              message: id
                ? 'Data siswa berhasil diperbarui.'
                : 'Siswa baru berhasil ditambahkan.',
            });
          }}
          onDeleteSiswa={(id) => {
            const hasHistory = db.absensiSiswa.some((a) => a.siswa_id === id);
            if (hasHistory) {
              setFlash({
                type: 'warning',
                message:
                  'Siswa memiliki riwayat absensi sehingga tidak dapat dihapus permanen. Ubah statusnya menjadi Non-Aktif.',
              });
              return;
            }
            setDb((prev) => ({
              ...prev,
              siswa: prev.siswa.filter((s) => s.id !== id),
            }));
            setFlash({
              type: 'success',
              message: 'Data siswa berhasil dihapus.',
            });
          }}
          onImportSiswaExcel={(rows) => {
            let added = 0;
            let updated = 0;
            setDb((prev) => {
              const nextKelas = [...prev.kelas];
              let nextKelasId = Math.max(0, ...nextKelas.map((k) => k.id)) + 1;
              const nextSiswa = [...prev.siswa];
              let nextSiswaId = Math.max(0, ...nextSiswa.map((s) => s.id)) + 1;

              rows.forEach((row) => {
                let kls = nextKelas.find(
                  (k) =>
                    k.nama_kelas.toLowerCase() === row.kelas.toLowerCase()
                );
                if (!kls) {
                  kls = {
                    id: nextKelasId++,
                    nama_kelas: row.kelas,
                    wali_kelas_id: null,
                  };
                  nextKelas.push(kls);
                }
                const existIdx = nextSiswa.findIndex((s) => s.nis === row.nis);
                if (existIdx >= 0) {
                  nextSiswa[existIdx] = {
                    ...nextSiswa[existIdx],
                    nama_siswa: row.nama_siswa,
                    kelas_id: kls.id,
                    jenis_kelamin: row.jenis_kelamin,
                    status_aktif: row.status_aktif,
                  };
                  updated++;
                } else {
                  nextSiswa.push({
                    id: nextSiswaId++,
                    nis: row.nis,
                    nama_siswa: row.nama_siswa,
                    kelas_id: kls.id,
                    jenis_kelamin: row.jenis_kelamin,
                    status_aktif: row.status_aktif,
                  });
                  added++;
                }
              });

              return { ...prev, kelas: nextKelas, siswa: nextSiswa };
            });
            setFlash({
              type: 'success',
              message: `Import Excel Siswa berhasil: ${added} ditambahkan, ${updated} diperbarui.`,
            });
          }}
          onSaveGuru={(data, id) => {
            setDb((prev) => ({
              ...prev,
              users: id
                ? prev.users.map((u) =>
                    u.id === id
                      ? {
                          ...u,
                          ...data,
                          password: data.password ?? u.password,
                        }
                      : u
                  )
                : [
                    ...prev.users,
                    {
                      ...data,
                      id: Math.max(0, ...prev.users.map((x) => x.id)) + 1,
                      password: data.password || '123456',
                      alamat: '',
                    },
                  ],
            }));
            setFlash({
              type: 'success',
              message: id
                ? 'Data pengguna/guru berhasil diperbarui.'
                : 'Akun guru/pengguna baru berhasil ditambahkan.',
            });
          }}
          onDeleteGuru={(id) => {
            if (id === currentUser.id) {
              setFlash({
                type: 'error',
                message:
                  'Tidak dapat menghapus akun Administrator yang sedang digunakan login.',
              });
              return;
            }
            const targetUser = db.users.find((u) => u.id === id);
            setDb((prev) => {
              const deletedJurnalIds = new Set(
                prev.jurnal.filter((j) => j.guru_id === id).map((j) => j.id)
              );
              return {
                ...prev,
                users: prev.users.filter((u) => u.id !== id),
                kelas: prev.kelas.map((k) =>
                  k.wali_kelas_id === id ? { ...k, wali_kelas_id: null } : k
                ),
                jadwal: prev.jadwal.filter((j) => j.guru_id !== id),
                absensiGuru: prev.absensiGuru.filter((a) => a.guru_id !== id),
                jurnal: prev.jurnal.filter((j) => j.guru_id !== id),
                absensiSiswa: prev.absensiSiswa.filter(
                  (ab) => !deletedJurnalIds.has(ab.jurnal_id)
                ),
                penilaian: prev.penilaian.filter((p) => p.guru_id !== id),
              };
            });
            setFlash({
              type: 'success',
              message: `Data ${
                targetUser?.nama_lengkap ?? 'guru/pengguna'
              } berhasil dihapus.`,
            });
          }}
          onImportGuruExcel={(rows) => {
            let added = 0;
            let updated = 0;
            setDb((prev) => {
              const nextUsers = [...prev.users];
              let nextUserId = Math.max(0, ...nextUsers.map((u) => u.id)) + 1;

              rows.forEach((row) => {
                const existIdx = nextUsers.findIndex(
                  (u) => u.no_hp === row.no_hp || u.nip === row.nip
                );
                if (existIdx >= 0) {
                  nextUsers[existIdx] = {
                    ...nextUsers[existIdx],
                    nip: row.nip,
                    nama_lengkap: row.nama_lengkap,
                    no_hp: row.no_hp,
                    jenis_kelamin: row.jenis_kelamin,
                    jabatan: row.jabatan,
                    role: row.role,
                    password: row.password || nextUsers[existIdx].password,
                    status_aktif: row.status_aktif,
                  };
                  updated++;
                } else {
                  nextUsers.push({
                    id: nextUserId++,
                    nip: row.nip,
                    nama_lengkap: row.nama_lengkap,
                    no_hp: row.no_hp,
                    jenis_kelamin: row.jenis_kelamin,
                    jabatan: row.jabatan,
                    role: row.role,
                    password: row.password || '123456',
                    alamat: '',
                    status_aktif: row.status_aktif,
                  });
                  added++;
                }
              });

              return { ...prev, users: nextUsers };
            });
            setFlash({
              type: 'success',
              message: `Import Excel Guru berhasil: ${added} ditambahkan, ${updated} diperbarui.`,
            });
          }}
          onAddKelas={(nama, waliId) => {
            setDb((prev) => ({
              ...prev,
              kelas: [
                ...prev.kelas,
                {
                  id: Math.max(0, ...prev.kelas.map((x) => x.id)) + 1,
                  nama_kelas: nama,
                  wali_kelas_id: waliId,
                },
              ],
            }));
            setFlash({
              type: 'success',
              message: 'Kelas baru berhasil ditambahkan.',
            });
          }}
          onDeleteKelas={(id) => {
            if (
              db.siswa.some((s) => s.kelas_id === id) ||
              db.jadwal.some((j) => j.kelas_id === id)
            ) {
              setFlash({
                type: 'warning',
                message:
                  'Kelas masih memiliki siswa atau jadwal mengajar terkait.',
              });
              return;
            }
            setDb((prev) => ({
              ...prev,
              kelas: prev.kelas.filter((k) => k.id !== id),
            }));
            setFlash({ type: 'success', message: 'Kelas berhasil dihapus.' });
          }}
          onAddMapel={(kode, nama) => {
            setDb((prev) => ({
              ...prev,
              mapel: [
                ...prev.mapel,
                {
                  id: Math.max(0, ...prev.mapel.map((x) => x.id)) + 1,
                  kode_mapel: kode,
                  nama_mapel: nama,
                },
              ],
            }));
            setFlash({
              type: 'success',
              message: 'Mata pelajaran baru berhasil ditambahkan.',
            });
          }}
          onDeleteMapel={(id) => {
            if (db.jadwal.some((j) => j.mapel_id === id)) {
              setFlash({
                type: 'warning',
                message: 'Mata pelajaran masih digunakan dalam jadwal.',
              });
              return;
            }
            setDb((prev) => ({
              ...prev,
              mapel: prev.mapel.filter((m) => m.id !== id),
            }));
            setFlash({
              type: 'success',
              message: 'Mata pelajaran berhasil dihapus.',
            });
          }}
          onBulkDeleteData={(scope) => {
            if (currentUser.role !== 'admin') return;
            setDb((prev) => {
              if (scope === 'siswa') {
                return {
                  ...prev,
                  siswa: [],
                  absensiSiswa: [],
                  penilaian: [],
                };
              }
              if (scope === 'guru') {
                return {
                  ...prev,
                  users: prev.users.filter((u) => u.id === currentUser.id),
                  kelas: prev.kelas.map((k) =>
                    k.wali_kelas_id === currentUser.id
                      ? k
                      : { ...k, wali_kelas_id: null }
                  ),
                  jadwal: [],
                  absensiGuru: [],
                  jurnal: [],
                  absensiSiswa: [],
                  penilaian: [],
                };
              }
              if (scope === 'transaksi') {
                return {
                  ...prev,
                  absensiGuru: [],
                  jurnal: [],
                  absensiSiswa: [],
                  penilaian: [],
                };
              }
              return {
                ...prev,
                users: prev.users.filter((u) => u.id === currentUser.id),
                kelas: [],
                mapel: [],
                jadwal: [],
                siswa: [],
                absensiGuru: [],
                jurnal: [],
                absensiSiswa: [],
                penilaian: [],
              };
            });
            const msgMap: Record<'siswa' | 'guru' | 'transaksi' | 'semua', string> = {
              siswa: 'Seluruh data siswa beserta riwayat absensi & nilainya berhasil dihapus.',
              guru: 'Seluruh data guru/pengguna lain (selain Administrator aktif) berhasil dihapus.',
              transaksi: 'Seluruh riwayat absensi, jurnal mengajar, dan penilaian berhasil dikosongkan.',
              semua: 'Semua data aplikasi berhasil dihapus (akun Administrator aktif dan lokasi sekolah tetap dipertahankan).',
            };
            setFlash({ type: 'success', message: msgMap[scope] });
          }}
          onSaveHariKerjaGuru={(guruId: number, days: DayName[]) => {
            if (currentUser.role !== 'admin') return;
            setDb((prev) => ({
              ...prev,
              users: prev.users.map((u) =>
                u.id === guruId ? { ...u, hari_kerja: days } : u
              ),
            }));
            const target = db.users.find((u) => u.id === guruId);
            setFlash({
              type: 'success',
              message: `Hari kerja mingguan ${
                target?.nama_lengkap ?? 'guru'
              } diperbarui (${days.length} hari/minggu).`,
            });
          }}
          onSaveWeeklyAttendance={(
            updates: Array<{
              guru_id: number;
              tanggal: string;
              status: AttendanceStatus | 'Hapus';
              keterangan: string;
            }>
          ) => {
            if (currentUser.role !== 'admin') return;
            setDb((prev) => {
              let nextList = [...prev.absensiGuru];
              let nextId = Math.max(0, ...nextList.map((x) => x.id)) + 1;

              updates.forEach((upd) => {
                const idx = nextList.findIndex(
                  (a) => a.guru_id === upd.guru_id && a.tanggal === upd.tanggal
                );
                if (upd.status === 'Hapus') {
                  if (idx >= 0) {
                    nextList.splice(idx, 1);
                  }
                  return;
                }
                const jamMasukVal =
                  upd.status === 'Hadir'
                    ? (idx >= 0 ? nextList[idx].jam_masuk : null) ||
                      prev.sekolah.jam_masuk_sekolah ||
                      '07:00'
                    : null;
                const jamPulangVal =
                  upd.status === 'Hadir'
                    ? (idx >= 0 ? nextList[idx].jam_pulang : null) ||
                      prev.sekolah.jam_pulang_sekolah ||
                      '15:00'
                    : null;
                if (idx >= 0) {
                  nextList[idx] = {
                    ...nextList[idx],
                    status: upd.status,
                    jam_masuk: jamMasukVal,
                    jam_pulang: jamPulangVal,
                    keterangan: upd.keterangan || null,
                  };
                } else {
                  nextList.push({
                    id: nextId++,
                    guru_id: upd.guru_id,
                    tanggal: upd.tanggal,
                    jam_masuk: jamMasukVal,
                    jam_pulang: jamPulangVal,
                    status: upd.status,
                    keterangan: upd.keterangan || null,
                    lat_masuk: null,
                    lng_masuk: null,
                  });
                }
              });

              return { ...prev, absensiGuru: nextList };
            });
            setFlash({
              type: 'success',
              message: `Kehadiran mingguan guru berhasil disimpan (${updates.length} entri diproses).`,
            });
          }}
          onRestoreBackup={(backupDb) => {
            if (currentUser.role !== 'admin') return;
            const defaults = createInitialDatabase();
            const restored: AppDatabase = {
              sekolah: {
                ...defaults.sekolah,
                ...(backupDb.sekolah ?? {}),
                jam_masuk_sekolah:
                  backupDb.sekolah?.jam_masuk_sekolah ||
                  defaults.sekolah.jam_masuk_sekolah,
                jam_pulang_sekolah:
                  backupDb.sekolah?.jam_pulang_sekolah ||
                  defaults.sekolah.jam_pulang_sekolah,
              },
              users:
                Array.isArray(backupDb.users) && backupDb.users.length > 0
                  ? backupDb.users.map((u) => ({
                      ...u,
                      hari_kerja:
                        Array.isArray(u.hari_kerja) && u.hari_kerja.length > 0
                          ? u.hari_kerja
                          : [...DEFAULT_HARI_KERJA],
                    }))
                  : defaults.users,
              kelas: Array.isArray(backupDb.kelas) ? backupDb.kelas : [],
              mapel: Array.isArray(backupDb.mapel) ? backupDb.mapel : [],
              jadwal: Array.isArray(backupDb.jadwal) ? backupDb.jadwal : [],
              absensiGuru: Array.isArray(backupDb.absensiGuru)
                ? backupDb.absensiGuru
                : [],
              jurnal: Array.isArray(backupDb.jurnal) ? backupDb.jurnal : [],
              siswa: Array.isArray(backupDb.siswa) ? backupDb.siswa : [],
              absensiSiswa: Array.isArray(backupDb.absensiSiswa)
                ? backupDb.absensiSiswa
                : [],
              penilaian: Array.isArray(backupDb.penilaian)
                ? backupDb.penilaian
                : [],
              kategoriPenilaian:
                Array.isArray(backupDb.kategoriPenilaian) &&
                backupDb.kategoriPenilaian.length > 0
                  ? backupDb.kategoriPenilaian
                  : createDefaultKategoriPenilaian(),
            };
            setDb(restored);
            const activeAdmin = restored.users.find(
              (u) => u.role === 'admin' && u.status_aktif
            );
            if (activeAdmin && !restored.users.some((u) => u.id === currentUser.id)) {
              setCurrentUserId(activeAdmin.id);
            }
            setFlash({
              type: 'success',
              message:
                'Seluruh basis data berhasil dipulihkan dari file backup JSON.',
            });
          }}
          sheetsConfig={sheetsConfig}
          sheetsBusy={sheetsBusy}
          onSaveSheetsConfig={handleSaveSheetsConfig}
          onTestSheetsConnection={handleTestSheetsConnection}
          onPullFromSheets={handlePullFromSheets}
          onPushToSheets={handlePushToSheets}
          onDisconnectSheets={handleDisconnectSheets}
        />
      )}
    </LayoutShell>
    <ThemePickerModal
      open={themeModalOpen}
      onClose={() => setThemeModalOpen(false)}
      colorTheme={colorTheme}
      darkMode={darkMode}
      onSelectTheme={handleSelectColorTheme}
      onSetDarkMode={setDarkModeValue}
    />
    </>
  );
}
