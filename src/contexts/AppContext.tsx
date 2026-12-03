import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { del as idbDel, get as idbGet, set as idbSet } from 'idb-keyval';
import {
  AppState,
  GenerationMode,
  LayoutType,
  PrintSheetSource,
  SheetHistoryItem,
  StickerProgressRow,
  UploadedSheetData,
} from '../types';
import { setByokKey } from '../services/firebase';
import {
  DEFAULT_INDIVIDUAL_PROMPTS,
  DEFAULT_TV_PROMPTS,
  revokeTrackedObjectUrls,
} from '../services/prompts';
import { useAuth } from './BoothAuthContext';

let inMemoryPhoto: string | null = null;
const IDB_CAPTURED_PHOTO_KEY = 'sf_captured_photo';
const SESSION_MEMORY_PHOTO_KEY = 'sf_memory_photo';

export function getMemoryPhoto(): string | null {
  if (inMemoryPhoto && inMemoryPhoto.startsWith('data:image')) {
    return inMemoryPhoto;
  }
  if (typeof window !== 'undefined') {
    try {
      const saved = sessionStorage.getItem(SESSION_MEMORY_PHOTO_KEY);
      if (saved && saved.startsWith('data:image')) {
        inMemoryPhoto = saved;
        return saved;
      }
    } catch {}
  }
  return null;
}

export function setMemoryPhoto(photo: string | null): void {
  inMemoryPhoto = photo;
  if (typeof window === 'undefined') return;
  try {
    if (photo && photo.startsWith('data:image')) {
      try {
        sessionStorage.setItem(SESSION_MEMORY_PHOTO_KEY, photo);
      } catch {}
      idbDel(IDB_CAPTURED_PHOTO_KEY).catch(() => {});
    } else {
      sessionStorage.removeItem(SESSION_MEMORY_PHOTO_KEY);
      idbDel(IDB_CAPTURED_PHOTO_KEY).catch(() => {});
    }
  } catch (err) {
    console.warn('Error caching reference photo:', err);
  }
}

export async function loadInitialPhoto(): Promise<string | null> {
  idbDel(IDB_CAPTURED_PHOTO_KEY).catch(() => {});
  return getMemoryPhoto();
}

let generationRunCounter = 0;

export function bumpGenerationRunId(): number {
  return ++generationRunCounter;
}

export function getGenerationRunId(): number {
  return generationRunCounter;
}

interface AppContextValue {
  isGenerating: boolean;
  setIsGenerating: React.Dispatch<React.SetStateAction<boolean>>;
  appState: AppState;
  setAppState: React.Dispatch<React.SetStateAction<AppState>>;
  previousAppState: AppState | null;
  setPreviousAppState: React.Dispatch<React.SetStateAction<AppState | null>>;
  mode: GenerationMode;
  setMode: React.Dispatch<React.SetStateAction<GenerationMode>>;
  capturedImageSrc: string | null;
  setCapturedImageSrc: React.Dispatch<React.SetStateAction<string | null>>;
  isCameraActive: boolean;
  setIsCameraActive: React.Dispatch<React.SetStateAction<boolean>>;
  uploadedSheetData: UploadedSheetData | null;
  setUploadedSheetData: React.Dispatch<
    React.SetStateAction<UploadedSheetData | null>
  >;
  lastCompiledSelectionKey: string;
  setLastCompiledSelectionKey: React.Dispatch<React.SetStateAction<string>>;
  userName: string;
  setUserName: (name: string) => void;
  includeNameOnStickers: boolean;
  setIncludeNameOnStickers: React.Dispatch<React.SetStateAction<boolean>>;
  promptText: string;
  setPromptText: React.Dispatch<React.SetStateAction<string>>;
  isAutoPrompt: boolean;
  setIsAutoPrompt: React.Dispatch<React.SetStateAction<boolean>>;
  finalStickerUrls: string[];
  setFinalStickerUrls: React.Dispatch<React.SetStateAction<string[]>>;
  stickerQuantities: number[];
  setStickerQuantities: React.Dispatch<React.SetStateAction<number[]>>;
  printSheetUrl: string;
  setPrintSheetUrl: React.Dispatch<React.SetStateAction<string>>;
  printSheetSource: PrintSheetSource;
  setPrintSheetSource: React.Dispatch<React.SetStateAction<PrintSheetSource>>;
  slipCode: string;
  setSlipCode: React.Dispatch<React.SetStateAction<string>>;
  codeError: string | null;
  setCodeError: React.Dispatch<React.SetStateAction<string | null>>;
  layoutType: LayoutType;
  setLayoutType: React.Dispatch<React.SetStateAction<LayoutType>>;
  photorealism: number;
  setPhotorealism: React.Dispatch<React.SetStateAction<number>>;
  loadingTextIndex: number;
  setLoadingTextIndex: React.Dispatch<React.SetStateAction<number>>;
  countdown: number | string | null;
  setCountdown: React.Dispatch<React.SetStateAction<number | string | null>>;
  uploadedFileUri: string | null;
  setUploadedFileUri: React.Dispatch<React.SetStateAction<string | null>>;
  uploadedFileMimeType: string | null;
  setUploadedFileMimeType: React.Dispatch<React.SetStateAction<string | null>>;
  currentPrompts: string[];
  setCurrentPrompts: React.Dispatch<React.SetStateAction<string[]>>;
  regeneratingIndices: Set<number>;
  setRegeneratingIndices: React.Dispatch<React.SetStateAction<Set<number>>>;
  editPrompts: string[];
  setEditPrompts: React.Dispatch<React.SetStateAction<string[]>>;
  errorMessage: string | null;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
  isDarkMode: boolean;
  setIsDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
  showSettings: boolean;
  setShowSettings: React.Dispatch<React.SetStateAction<boolean>>;
  customTemplateUrl: string | null;
  setCustomTemplateUrl: React.Dispatch<React.SetStateAction<string | null>>;
  isDebugMode: boolean;
  setIsDebugMode: React.Dispatch<React.SetStateAction<boolean>>;
  generationProgress: string;
  setGenerationProgress: React.Dispatch<React.SetStateAction<string>>;
  sendToPrinter: boolean;
  setSendToPrinter: React.Dispatch<React.SetStateAction<boolean>>;
  firebaseUploadEnabled: boolean;
  setFirebaseUploadEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  selectedStyle: string;
  setSelectedStyle: React.Dispatch<React.SetStateAction<string>>;
  customStylePrompt: string;
  setCustomStylePrompt: React.Dispatch<React.SetStateAction<string>>;
  uniqueStickerCount: number;
  setUniqueStickerCount: React.Dispatch<React.SetStateAction<number>>;
  aiModel: string;
  setAiModel: React.Dispatch<React.SetStateAction<string>>;
  selectedDeviceId: string;
  setSelectedDeviceId: (deviceId: string) => void;
  stickerHistory: string[];
  setStickerHistory: React.Dispatch<React.SetStateAction<string[]>>;
  selectedStickerUrls: string[];
  setSelectedStickerUrls: React.Dispatch<React.SetStateAction<string[]>>;
  wasDbEmptyOnLoad: boolean | null;
  machineStickers: string[];
  addToStickerHistory: (urls: string[], autoSelect?: boolean) => void;
  clearStickerHistory: () => Promise<void>;
  clearMachineStickers: () => void;
  sheetHistory: SheetHistoryItem[];
  setSheetHistory: React.Dispatch<React.SetStateAction<SheetHistoryItem[]>>;
  addSheetToHistory: (sheetUrl: string, title?: string) => void;
  deleteSheetFromHistory: (id: string) => void;
  clearSheetHistory: () => void;
  stickerProgress: StickerProgressRow[];
  setStickerProgress: React.Dispatch<
    React.SetStateAction<StickerProgressRow[]>
  >;
  verboseLogs: string[];
  setVerboseLogs: React.Dispatch<React.SetStateAction<string[]>>;
  updateStickerProgress: (
    id: number,
    patch: Partial<StickerProgressRow>
  ) => void;
  removeStickerProgress: (id: number) => void;
  addVerboseLog: (message: string) => void;
  resetProgress: () => void;
  eventId: string;
  eventName: string;
  setEventName: (name: string) => void;
  individualPrompts: string[];
  setIndividualPrompts: React.Dispatch<React.SetStateAction<string[]>>;
  tvPrompts: string[];
  resetApp: () => Promise<void>;
  retakePhoto: () => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();

  const [appState, setAppState] = useState<AppState>(() => {
    if (
      typeof window !== 'undefined' &&
      sessionStorage.getItem('sf_session_active') === '1'
    ) {
      const saved = sessionStorage.getItem('sf_app_state');
      if (
        saved === 'WELCOME' ||
        saved === 'SUCCESS' ||
        saved === 'PRINT' ||
        saved === 'UPLOAD'
      ) {
        return saved;
      }
    }
    return 'WELCOME';
  });

  const [previousAppState, setPreviousAppState] = useState<AppState | null>(
    null
  );
  const [mode, setMode] = useState<GenerationMode>('individual');
  const [isGenerating, setIsGenerating] = useState(false);

  const [userName, setUserNameRaw] = useState<string>(
    () =>
      (typeof window !== 'undefined' &&
        sessionStorage.getItem('sf_session_active') === '1' &&
        sessionStorage.getItem('sf_user_name')) ||
      ''
  );
  const userEditedNameRef = useRef<boolean>(
    typeof window !== 'undefined' &&
      sessionStorage.getItem('sf_session_active') === '1' &&
      !!sessionStorage.getItem('sf_user_name')
  );
  const lastAutofilledUidRef = useRef<string | null>(null);

  useEffect(() => {
    const uid = user?.uid || null;
    if (user?.displayName && uid !== lastAutofilledUidRef.current) {
      lastAutofilledUidRef.current = uid;
      if (!userEditedNameRef.current && !userName) {
        setUserNameRaw(user.displayName.split(' ')[0]);
      }
    } else if (!user) {
      lastAutofilledUidRef.current = null;
      userEditedNameRef.current = false;
    }
  }, [user, userName]);

  const setUserName = useCallback((name: string) => {
    userEditedNameRef.current = true;
    setUserNameRaw(name);
  }, []);

  const [includeNameOnStickers, setIncludeNameOnStickers] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      sessionStorage.getItem('sf_session_active') === '1'
        ? sessionStorage.getItem('sf_include_name') === '1'
        : false
  );

  const [capturedImageSrc, setCapturedImageSrcRaw] = useState<string | null>(
    () => getMemoryPhoto()
  );

  const setCapturedImageSrc = useCallback(
    (updater: React.SetStateAction<string | null>) => {
      setCapturedImageSrcRaw((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        setMemoryPhoto(next);
        return next;
      });
    },
    []
  );

  const [isCameraActive, setIsCameraActive] = useState<boolean>(
    () =>
      !(
        typeof window !== 'undefined' &&
        sessionStorage.getItem('sf_session_active') === '1' &&
        sessionStorage.getItem('sf_is_camera_active') === '0'
      )
  );

  const [uploadedSheetData, setUploadedSheetData] =
    useState<UploadedSheetData | null>(null);
  const [lastCompiledSelectionKey, setLastCompiledSelectionKey] =
    useState<string>(
      () =>
        (typeof window !== 'undefined' &&
          sessionStorage.getItem('sf_session_active') === '1' &&
          sessionStorage.getItem('sf_last_compiled_key')) ||
        ''
    );

  const [promptText, setPromptText] = useState<string>(
    () =>
      (typeof window !== 'undefined' &&
        sessionStorage.getItem('sf_session_active') === '1' &&
        sessionStorage.getItem('sf_prompt_text')) ||
      ''
  );

  const [isAutoPrompt, setIsAutoPrompt] = useState<boolean>(() => {
    if (
      typeof window !== 'undefined' &&
      sessionStorage.getItem('sf_session_active') === '1'
    ) {
      const saved = sessionStorage.getItem('sf_is_auto_prompt');
      if (saved !== null) return saved === '1';
    }
    return true;
  });

  const [finalStickerUrls, setFinalStickerUrls] = useState<string[]>([]);
  const [stickerQuantities, setStickerQuantities] = useState<number[]>([]);
  const [printSheetUrl, setPrintSheetUrl] = useState<string>('');
  const [printSheetSource, setPrintSheetSource] = useState<PrintSheetSource>(
    () => {
      if (
        typeof window !== 'undefined' &&
        sessionStorage.getItem('sf_session_active') === '1'
      ) {
        const saved = sessionStorage.getItem('sf_print_sheet_source');
        if (saved === 'upload' || saved === 'generated') return saved;
      }
      return 'generated';
    }
  );

  const [slipCode, setSlipCode] = useState<string>(
    () =>
      (typeof window !== 'undefined' &&
        sessionStorage.getItem('sf_session_active') === '1' &&
        sessionStorage.getItem('sf_slip_code')) ||
      ''
  );
  const [codeError, setCodeError] = useState<string | null>(null);
  const [layoutType, setLayoutType] = useState<LayoutType>('grid2x4');
  const [photorealism, setPhotorealism] = useState<number>(50);
  const [loadingTextIndex, setLoadingTextIndex] = useState<number>(0);
  const [countdown, setCountdown] = useState<number | string | null>(null);
  const [uploadedFileUri, setUploadedFileUri] = useState<string | null>(null);
  const [uploadedFileMimeType, setUploadedFileMimeType] = useState<
    string | null
  >(null);
  const [currentPrompts, setCurrentPrompts] = useState<string[]>([]);
  const [regeneratingIndices, setRegeneratingIndices] = useState<Set<number>>(
    new Set()
  );
  const [editPrompts, setEditPrompts] = useState<string[]>([
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ]);

  const [selectedStyle, setSelectedStyle] = useState<string>('lucky');
  const [customStylePrompt, setCustomStylePrompt] = useState<string>(
    'Each sticker will be created in a distinct, randomly chosen visual genre'
  );
  const [uniqueStickerCount, setUniqueStickerCount] = useState<number>(8);
  const [aiModel, setAiModel] = useState<string>('gemini-3.1-flash-lite-image');

  const [selectedDeviceId, setSelectedDeviceIdRaw] = useState<string>(
    () =>
      (typeof window !== 'undefined' &&
        (localStorage.getItem('sticker_foundry_camera') ||
          localStorage.getItem('sticker_foundry_camera_id'))) ||
      ''
  );

  const setSelectedDeviceId = useCallback((deviceId: string) => {
    setSelectedDeviceIdRaw(deviceId);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('sticker_foundry_camera', deviceId);
        localStorage.setItem('sticker_foundry_camera_id', deviceId);
      } catch {}
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.setItem('sf_session_active', '1');
      if (
        appState === 'WELCOME' ||
        appState === 'SUCCESS' ||
        appState === 'PRINT' ||
        appState === 'UPLOAD'
      ) {
        sessionStorage.setItem('sf_app_state', appState);
      }
      sessionStorage.setItem('sf_user_name', userName);
      sessionStorage.setItem(
        'sf_include_name',
        includeNameOnStickers ? '1' : '0'
      );
      sessionStorage.setItem('sf_prompt_text', promptText);
      sessionStorage.setItem('sf_is_auto_prompt', isAutoPrompt ? '1' : '0');
      sessionStorage.setItem('sf_slip_code', slipCode);
      sessionStorage.setItem('sf_print_sheet_source', printSheetSource || '');
      sessionStorage.setItem('sf_last_compiled_key', lastCompiledSelectionKey);
      sessionStorage.setItem('sf_is_camera_active', isCameraActive ? '1' : '0');
    } catch {}
  }, [
    appState,
    userName,
    includeNameOnStickers,
    promptText,
    isAutoPrompt,
    slipCode,
    printSheetSource,
    lastCompiledSelectionKey,
    isCameraActive,
  ]);

  const [stickerHistory, setStickerHistory] = useState<string[]>([]);
  const [sheetHistory, setSheetHistory] = useState<SheetHistoryItem[]>([]);
  const [machineStickers, setMachineStickers] = useState<string[]>([]);
  const [selectedStickerUrls, setSelectedStickerUrlsRaw] = useState<string[]>(
    []
  );
  const [wasDbEmptyOnLoad, setWasDbEmptyOnLoad] = useState<boolean | null>(
    null
  );

  const setSelectedStickerUrls = useCallback(
    (updater: React.SetStateAction<string[]>) => {
      setSelectedStickerUrlsRaw((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        idbSet('selectedStickerUrls', next).catch((err) =>
          console.warn('Failed to save selectedStickerUrls:', err)
        );
        return next;
      });
    },
    []
  );

  useEffect(() => {
    if (!localStorage.getItem('stickerPrefix')) {
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const prefix = letters[Math.floor(Math.random() * letters.length)];
      localStorage.setItem('stickerPrefix', prefix);
    }

    idbGet<SheetHistoryItem[]>('sheetHistory')
      .then((items) => {
        if (items && Array.isArray(items)) setSheetHistory(items);
      })
      .catch((err) => console.warn('Failed to load sheetHistory from idb:', err));

    idbDel('uploadedSheetData').catch(() => {});
    idbDel('printSheetUrl').catch(() => {});

    loadInitialPhoto()
      .then((photo) => {
        if (photo) setCapturedImageSrcRaw(photo);
      })
      .catch(() => {});

    idbGet<string[]>('stickerHistory')
      .then((items) => {
        if (items && Array.isArray(items)) {
          setStickerHistory(items);
          setWasDbEmptyOnLoad(items.length === 0);
          idbGet<string[]>('selectedStickerUrls').then((sel) => {
            if (!sel || !Array.isArray(sel) || sel.length === 0) {
              setSelectedStickerUrlsRaw(items.slice(0, 8));
            }
          });
        } else {
          setWasDbEmptyOnLoad(true);
        }
      })
      .catch((err) => {
        console.warn('Failed to load stickerHistory from idb:', err);
        setWasDbEmptyOnLoad(true);
      });

    idbGet<string[]>('selectedStickerUrls')
      .then((sel) => {
        if (sel && Array.isArray(sel) && sel.length > 0) {
          setSelectedStickerUrlsRaw(sel);
        }
      })
      .catch((err) =>
        console.warn('Failed to load selectedStickerUrls from idb:', err)
      );

    idbGet<string[]>('machineStickers')
      .then((items) => {
        if (items && Array.isArray(items)) setMachineStickers(items);
      })
      .catch((err) =>
        console.warn('Failed to load machineStickers from idb:', err)
      );
  }, []);

  const addToStickerHistory = useCallback(
    (urls: string[], autoSelect = true) => {
      const valid = urls.filter((u) => u && u.length > 100);
      if (valid.length === 0) return;

      setStickerHistory((prev) => {
        const next = [...valid, ...prev].slice(0, 50);
        idbSet('stickerHistory', next).catch((err) => {
          console.warn(
            `IndexedDB quota exceeded or save failed with ${next.length} photos`,
            err
          );
        });
        if (autoSelect) {
          setSelectedStickerUrls((sel) =>
            sel && sel.length > 0 ? sel : next.slice(0, 8)
          );
        }
        return next;
      });

      setMachineStickers((prev) => {
        const next = [...valid, ...prev].slice(0, 200);
        idbSet('machineStickers', next).catch((err) => {
          console.warn(
            `IndexedDB quota exceeded for machineStickers with ${next.length} photos`,
            err
          );
        });
        return next;
      });
    },
    [setSelectedStickerUrls]
  );

  const clearStickerHistory = useCallback(async () => {
    setStickerHistory([]);
    setSelectedStickerUrls([]);
    try {
      await Promise.all([
        idbDel('stickerHistory'),
        idbDel('selectedStickerUrls'),
      ]);
    } catch (err) {
      console.warn('Failed to clear stickerHistory from idb:', err);
    }
  }, [setSelectedStickerUrls]);

  const clearMachineStickers = useCallback(() => {
    setMachineStickers([]);
    idbDel('machineStickers').catch((err) =>
      console.warn('Failed to clear machineStickers from idb:', err)
    );
  }, []);

  const addSheetToHistory = useCallback(
    (sheetUrl: string, title?: string) => {
      if (!sheetUrl || sheetUrl.length < 100) return;
      const item: SheetHistoryItem = {
        id:
          'sheet_' +
          Date.now() +
          '_' +
          Math.random().toString(36).substring(2, 7),
        sheetUrl,
        createdAt: Date.now(),
        title: title || `Sticker Sheet #${sheetHistory.length + 1}`,
      };
      setSheetHistory((prev) => {
        if (prev.some((s) => s.sheetUrl === sheetUrl)) return prev;
        const next = [item, ...prev].slice(0, 30);
        idbSet('sheetHistory', next).catch((err) =>
          console.warn('Failed to save sheetHistory to idb:', err)
        );
        return next;
      });
    },
    [sheetHistory.length]
  );

  const deleteSheetFromHistory = useCallback((id: string) => {
    setSheetHistory((prev) => {
      const next = prev.filter((s) => s.id !== id);
      idbSet('sheetHistory', next).catch((err) =>
        console.warn('Failed to delete sheet from idb:', err)
      );
      return next;
    });
  }, []);

  const clearSheetHistory = useCallback(() => {
    setSheetHistory([]);
    idbDel('sheetHistory').catch((err) =>
      console.warn('Failed to clear sheetHistory from idb:', err)
    );
  }, []);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(true);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [customTemplateUrl, setCustomTemplateUrl] = useState<string | null>(
    null
  );
  const [isDebugMode, setIsDebugMode] = useState<boolean>(false);
  const [generationProgress, setGenerationProgress] = useState<string>('');
  const [sendToPrinter, setSendToPrinter] = useState<boolean>(false);
  const [firebaseUploadEnabled, setFirebaseUploadEnabled] =
    useState<boolean>(true);

  const [eventId, setEventId] = useState<string>('activeEvent');
  const [boothLoadedName, setBoothLoadedName] = useState<string>('');
  const [eventName, setEventNameRaw] = useState<string>(
    () =>
      (typeof window !== 'undefined' &&
        localStorage.getItem('event_name_override')) ||
      ''
  );

  const [individualPrompts, setIndividualPromptsRaw] = useState<string[]>(
    () => {
      if (typeof window !== 'undefined') {
        try {
          const saved = localStorage.getItem('custom_individual_prompts');
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed;
          }
        } catch {}
      }
      return DEFAULT_INDIVIDUAL_PROMPTS;
    }
  );

  const setIndividualPrompts = useCallback(
    (updater: React.SetStateAction<string[]>) => {
      setIndividualPromptsRaw((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(
              'custom_individual_prompts',
              JSON.stringify(next)
            );
          } catch {}
        }
        return next;
      });
    },
    []
  );

  const [tvPrompts] = useState<string[]>(DEFAULT_TV_PROMPTS);

  const setEventName = useCallback(
    (name: string) => {
      if (name) {
        localStorage.setItem('event_name_override', name);
      } else {
        localStorage.removeItem('event_name_override');
      }
      setEventNameRaw(boothLoadedName || name || '');
      window.dispatchEvent(
        new CustomEvent('event-name-override-changed', { detail: name })
      );
    },
    [boothLoadedName]
  );

  useEffect(() => {
    const onOverrideChanged = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      setEventNameRaw(boothLoadedName || detail || '');
    };
    const onBoothNameLoaded = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail || '';
      setBoothLoadedName(detail);
      const override = localStorage.getItem('event_name_override');
      setEventNameRaw(detail || override || '');
    };

    window.addEventListener('event-name-override-changed', onOverrideChanged);
    window.addEventListener('booth-name-loaded', onBoothNameLoaded);
    return () => {
      window.removeEventListener(
        'event-name-override-changed',
        onOverrideChanged
      );
      window.removeEventListener('booth-name-loaded', onBoothNameLoaded);
    };
  }, [boothLoadedName]);

  useEffect(() => {
    const fromQuery =
      new URLSearchParams(window.location.search).get('event') || 'activeEvent';
    setEventId(fromQuery);
  }, []);

  const [stickerProgress, setStickerProgress] = useState<StickerProgressRow[]>(
    []
  );
  const [verboseLogs, setVerboseLogs] = useState<string[]>([]);

  const updateStickerProgress = useCallback(
    (id: number, patch: Partial<StickerProgressRow>) => {
      setStickerProgress((prev) =>
        prev.some((row) => row.id === id)
          ? prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
          : [
              ...prev,
              {
                id,
                theme: '',
                status: 'idle' as const,
                progressText: '',
                ...patch,
              },
            ].sort((a, b) => a.id - b.id)
      );
    },
    []
  );

  const removeStickerProgress = useCallback((id: number) => {
    setStickerProgress((prev) => prev.filter((row) => row.id !== id));
  }, []);

  const addVerboseLog = useCallback((message: string) => {
    const time = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    setVerboseLogs((prev) => [...prev, `[${time}] ${message}`]);
  }, []);

  const resetProgress = useCallback(() => {
    setStickerProgress([]);
    setVerboseLogs([]);
  }, []);

  const resetApp = useCallback(async () => {
    setByokKey('');
    revokeTrackedObjectUrls();
    setAppState('WELCOME');
    setPreviousAppState(null);
    setCapturedImageSrc(null);
    setIsCameraActive(true);
    setUploadedSheetData(null);
    setLastCompiledSelectionKey('');
    userEditedNameRef.current = false;
    lastAutofilledUidRef.current = null;
    setUserNameRaw('');
    setPromptText('');
    setFinalStickerUrls([]);
    setPrintSheetUrl('');
    setPrintSheetSource('generated');
    setSlipCode('');
    setCodeError(null);
    setCurrentPrompts([]);
    resetProgress();

    try {
      sessionStorage.removeItem('sf_session_active');
      sessionStorage.removeItem('sf_app_state');
      sessionStorage.removeItem('sf_user_name');
      sessionStorage.removeItem('sf_include_name');
      sessionStorage.removeItem('sf_prompt_text');
      sessionStorage.removeItem('sf_is_auto_prompt');
      sessionStorage.removeItem('sf_slip_code');
      sessionStorage.removeItem('sf_print_sheet_source');
      sessionStorage.removeItem('sf_last_compiled_key');
      sessionStorage.removeItem('sf_is_camera_active');
    } catch {}

    await Promise.all([
      clearStickerHistory(),
      idbDel('capturedImageSrc').catch(() => {}),
      idbDel('printSheetUrl').catch(() => {}),
      idbDel('uploadedSheetData').catch(() => {}),
    ]);

    window.location.reload();
  }, [clearStickerHistory, resetProgress, setCapturedImageSrc]);

  const retakePhoto = useCallback(() => {
    if (isGenerating) {
      bumpGenerationRunId();
      setIsGenerating(false);
      resetProgress();
    }
    setIsCameraActive(true);
    setAppState('WELCOME');
  }, [isGenerating, resetProgress]);

  const value: AppContextValue = {
    isGenerating,
    setIsGenerating,
    appState,
    setAppState,
    previousAppState,
    setPreviousAppState,
    mode,
    setMode,
    capturedImageSrc,
    setCapturedImageSrc,
    isCameraActive,
    setIsCameraActive,
    uploadedSheetData,
    setUploadedSheetData,
    lastCompiledSelectionKey,
    setLastCompiledSelectionKey,
    userName,
    setUserName,
    includeNameOnStickers,
    setIncludeNameOnStickers,
    promptText,
    setPromptText,
    isAutoPrompt,
    setIsAutoPrompt,
    finalStickerUrls,
    setFinalStickerUrls,
    stickerQuantities,
    setStickerQuantities,
    printSheetUrl,
    setPrintSheetUrl,
    printSheetSource,
    setPrintSheetSource,
    slipCode,
    setSlipCode,
    codeError,
    setCodeError,
    layoutType,
    setLayoutType,
    photorealism,
    setPhotorealism,
    loadingTextIndex,
    setLoadingTextIndex,
    countdown,
    setCountdown,
    uploadedFileUri,
    setUploadedFileUri,
    uploadedFileMimeType,
    setUploadedFileMimeType,
    currentPrompts,
    setCurrentPrompts,
    regeneratingIndices,
    setRegeneratingIndices,
    editPrompts,
    setEditPrompts,
    errorMessage,
    setErrorMessage,
    isDarkMode,
    setIsDarkMode,
    showSettings,
    setShowSettings,
    customTemplateUrl,
    setCustomTemplateUrl,
    isDebugMode,
    setIsDebugMode,
    generationProgress,
    setGenerationProgress,
    sendToPrinter,
    setSendToPrinter,
    firebaseUploadEnabled,
    setFirebaseUploadEnabled,
    selectedStyle,
    setSelectedStyle,
    customStylePrompt,
    setCustomStylePrompt,
    uniqueStickerCount,
    setUniqueStickerCount,
    aiModel,
    setAiModel,
    selectedDeviceId,
    setSelectedDeviceId,
    stickerHistory,
    setStickerHistory,
    selectedStickerUrls,
    setSelectedStickerUrls,
    wasDbEmptyOnLoad,
    machineStickers,
    addToStickerHistory,
    clearStickerHistory,
    clearMachineStickers,
    sheetHistory,
    setSheetHistory,
    addSheetToHistory,
    deleteSheetFromHistory,
    clearSheetHistory,
    stickerProgress,
    setStickerProgress,
    verboseLogs,
    setVerboseLogs,
    updateStickerProgress,
    removeStickerProgress,
    addVerboseLog,
    resetProgress,
    eventId,
    eventName,
    setEventName,
    individualPrompts,
    setIndividualPrompts,
    tvPrompts,
    resetApp,
    retakePhoto,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return ctx;
}

export function useEventConfig() {
  const {
    eventId,
    eventName,
    setEventName,
    individualPrompts,
    tvPrompts,
  } = useAppContext();
  return {
    eventId,
    eventName: eventName || '',
    setEventName,
    individualPrompts,
    tvPrompts,
  };
}
