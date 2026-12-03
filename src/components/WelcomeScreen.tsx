import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Webcam from 'react-webcam';
import { motion } from 'motion/react';
import {
  Camera,
  CircleAlert,
  CloudUpload,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  RefreshCw,
  Sparkles,
  VideoOff,
  X,
} from 'lucide-react';
import { useAppContext } from '../contexts/AppContext';
import { useAuth, useBooth } from '../contexts/BoothAuthContext';
import { useCameraDevices } from '../hooks/useCameraDevices';
import { useStickerGeneration } from '../hooks/useStickerGeneration';
import { trackMetric } from '../services/analytics';
import { getByokKey, setByokKey } from '../services/firebase';
import { scrollFieldIntoView } from '../utils/helpers';
import { FooterBadges } from './FooterBadges';
import { Header } from './Header';
import { ParticleOrb } from './ParticleOrb';

function createMockWebcamDataUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 800, 600);
    grad.addColorStop(0, '#FF007F');
    grad.addColorStop(0.5, '#7F00FF');
    grad.addColorStop(1, '#00F5FF');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 800, 600);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 2;
    for (let x = 0; x < 800; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 600);
      ctx.stroke();
    }
    for (let y = 0; y < 600; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(800, y);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.beginPath();
    ctx.ellipse(400, 520, 220, 150, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(370, 320, 60, 80);
    ctx.beginPath();
    ctx.arc(400, 260, 110, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#121212';
    ctx.beginPath();
    ctx.ellipse(350, 250, 35, 25, 0.1, 0, Math.PI * 2);
    ctx.ellipse(450, 250, 35, 25, -0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#121212';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(375, 245);
    ctx.quadraticCurveTo(400, 235, 425, 245);
    ctx.stroke();

    ctx.strokeStyle = '#FF007F';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(400, 295, 35, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();

    ctx.fillStyle = '#FFFF00';
    const drawStar = (
      cx: number,
      cy: number,
      spikes: number,
      outerR: number,
      innerR: number
    ) => {
      let rot = (Math.PI / 2) * 3;
      const step = Math.PI / spikes;
      ctx.beginPath();
      ctx.moveTo(cx, cy - outerR);
      for (let i = 0; i < spikes; i++) {
        ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
        rot += step;
        ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
        rot += step;
      }
      ctx.lineTo(cx, cy - outerR);
      ctx.closePath();
      ctx.fill();
    };
    drawStar(150, 150, 4, 30, 12);
    drawStar(650, 180, 4, 25, 10);
    drawStar(200, 450, 4, 20, 8);

    ctx.fillStyle = 'white';
    ctx.font = 'bold 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    ctx.shadowBlur = 10;
    ctx.fillText('AI Builder', 400, 460);

    ctx.fillStyle = '#FFFF00';
    ctx.font = 'bold 20px monospace';
    ctx.shadowBlur = 0;
    ctx.fillText('[ DEMO MODE: MOCK WEBCAM ACTIVE ]', 400, 550);
  }
  return canvas.toDataURL('image/jpeg', 0.92);
}

const COUNTDOWN_QUIPS: Record<number, string[]> = {
  5: [
    'Striking the pose... ⏱️',
    'Gather the squad or get ready! 👥',
    'Finding the spotlight... 💡',
    'Deploying full radiance... ✨',
    'Setting up the masterpiece... 🎨',
  ],
  4: [
    'Locking in focus... 🎯',
    'Checking your angles... 📐',
    'Looking fabulous already! 🌟',
    'Vibe check passing... ⚡',
    'Almost ready to shine... 💎',
  ],
  3: [
    'Locating your good side... 🔍',
    'Act like a sticker icon! ✨',
    "Pretend you know what you're doing... 😎",
    'Initiating photogenic protocol... 🤖',
    'Deploying maximum charm... 💫',
  ],
  2: [
    'Channeling main character energy... ⚡',
    'Unlocking sticker potential... 🔓',
    'Hold that million-dollar grin! 💎',
    "Act natural! Nobody's looking... 😉",
    'Loading face magic... 🪄',
  ],
  1: [
    "Freeze! Don't blink or you'll be a meme! 🤪",
    'Strike your ultimate pose! 📸',
    'Preparing for sticker stardom... 🌟',
    'Pure perfection incoming! ✨',
    'Hold still, master of poses! 🧘',
  ],
};

const SNAP_EXCLAMATIONS = [
  'Say Cheese! 🧀',
  'Boom! Flash! 📸',
  'Stickerized! ⚡',
  'Work It! 💃',
  'Gotcha! 🎯',
  'Perfection! 👌',
];

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext || (window as any).webkitAudioContext || undefined;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function WelcomeScreen() {
  const {
    isGenerating,
    stickerProgress,
    retakePhoto,
    setAppState,
    setErrorMessage,
    stickerHistory,
    finalStickerUrls,
    userName,
    setUserName,
    includeNameOnStickers,
    setIncludeNameOnStickers,
    capturedImageSrc,
    setCapturedImageSrc,
    isCameraActive,
    setIsCameraActive,
    countdown,
    setCountdown,
    uniqueStickerCount,
  } = useAppContext();

  useAuth();
  const { booth, boothId } = useBooth();

  const [showKeyDialog, setShowKeyDialog] = useState(false);
  const [savedByok, setSavedByok] = useState(() => getByokKey());
  const [byokDraft, setByokDraft] = useState(() => getByokKey());
  const [showByokPlain, setShowByokPlain] = useState(false);

  const keyBtnRef = useRef<HTMLButtonElement>(null);
  const keyInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSavedByok(getByokKey());
  }, []);

  const closeKeyDialog = useCallback(() => {
    setShowKeyDialog(false);
    keyBtnRef.current?.focus();
  }, []);

  const saveKey = () => {
    setByokKey(byokDraft);
    const active = getByokKey();
    setSavedByok(active);
    if (active) {
      trackMetric('byok_saved', boothId);
    }
    closeKeyDialog();
  };

  const clearKey = () => {
    setByokKey('');
    setByokDraft('');
    setSavedByok('');
    closeKeyDialog();
  };

  useEffect(() => {
    if (!showKeyDialog) return;
    const focusTimer = setTimeout(() => {
      keyInputRef.current?.focus();
    }, 0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeKeyDialog();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showKeyDialog, closeKeyDialog]);

  const tickerContent = useMemo(() => {
    const unit = `SNAP · STICK · PRINT · ${
      booth?.name ? `BOOTH · ${booth.name.toUpperCase()} · ` : ''
    }`;
    return Array(12).fill(unit).join('');
  }, [booth?.name]);

  const { handleGenerate } = useStickerGeneration();

  const stickerRows = useMemo(
    () => stickerProgress.filter((r) => r.id > 0),
    [stickerProgress]
  );
  const completedCount = useMemo(
    () => stickerRows.filter((r) => r.status === 'completed').length,
    [stickerRows]
  );
  const totalCount =
    stickerRows.length > 0 ? stickerRows.length : uniqueStickerCount || 8;

  const {
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    refreshDevices,
    cameraStatus,
    setCameraStatus,
    requestCamera,
    handleCameraError,
    isOsBlocked,
    isInIframe,
  } = useCameraDevices();

  const webcamRef = useRef<Webcam>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [cameraFallbackToast, setCameraFallbackToast] = useState<string | null>(
    null
  );
  const [useGenericConstraints, setUseGenericConstraints] = useState(false);
  const [switchingCamera, setSwitchingCamera] = useState(false);
  const trackedBlockedRef = useRef(false);

  useEffect(() => {
    if (
      (cameraStatus === 'denied' || isOsBlocked) &&
      !trackedBlockedRef.current
    ) {
      trackedBlockedRef.current = true;
      trackMetric('camera_blocked', boothId);
    }
  }, [cameraStatus, isOsBlocked, boothId]);

  useEffect(() => {
    setUseGenericConstraints(false);
  }, [selectedDeviceId]);

  const handleRetryCamera = useCallback(async () => {
    setErrorMessage('');
    setUseGenericConstraints(false);
    await requestCamera();
  }, [requestCamera, setErrorMessage]);

  const cameraHelpCopy = useMemo(() => {
    if (typeof navigator === 'undefined') {
      return {
        instruction:
          'Allow camera access for this site in your browser settings, then reload this page.',
      };
    }

    const ua = navigator.userAgent || '';
    const touchPoints = navigator.maxTouchPoints || 0;
    const isMobileUaData = !!(navigator as any).userAgentData?.mobile;
    const isMacDesktop = /Macintosh/i.test(ua) && touchPoints <= 1;
    const isWindows = /Windows/i.test(ua);

    if (isOsBlocked) {
      if (isMacDesktop) {
        return {
          instruction:
            'Chrome site permission is allowed, but macOS is blocking Chrome: Open System Settings > Privacy & Security > Camera, and turn ON Google Chrome.',
          extraLine:
            'After switching ON Google Chrome in macOS System Settings, reload this page or restart Chrome.',
        };
      }
      if (isWindows) {
        return {
          instruction:
            "Chrome site permission is allowed, but Windows is blocking Chrome: Open Settings > Privacy & security > Camera, and turn ON 'Let desktop apps access your camera'.",
          extraLine:
            'Make sure Google Chrome is allowed under desktop apps, then reload this page.',
        };
      }
      return {
        instruction:
          'Chrome site permission is allowed, but your operating system or another app is blocking the camera.',
        extraLine:
          'Check system permissions, close any apps using the camera (Meet, Zoom, FaceTime), and reload.',
      };
    }

    if (/Android/i.test(ua) || (isMobileUaData && /Android/i.test(ua))) {
      return {
        instruction:
          'At the top of the screen, tap the small icon just left of the web address (sliders or padlock). Tap Permissions, turn Camera on, then reload this page.',
      };
    }

    if (
      /(iPhone|iPod|iPad)/i.test(ua) ||
      (/Macintosh/i.test(ua) && touchPoints > 1)
    ) {
      if (/(CriOS|EdgiOS|FxiOS)/i.test(ua)) {
        return {
          instruction:
            "Open your iPhone's Settings app, scroll down to this browser, turn Camera on, then come back and reload this page.",
        };
      }
      return {
        instruction:
          'Tap aA at the left of the address bar at the top (or bottom) of the screen. Tap Website Settings, set Camera to Allow, then reload this page.',
      };
    }

    const isFirefox = /Firefox/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg/i.test(ua);
    let instruction =
      'In the address bar at the top of the browser, click the small icon just left of the web address (sliders or padlock). Set Camera to Allow, then reload this page.';
    if (isFirefox) {
      instruction =
        'In the address bar at the top of the browser, click the camera icon with a line through it (left of the web address). Remove the block, then reload this page.';
    } else if (isSafari) {
      instruction =
        'In the menu bar at the top of the screen, click Safari > Settings > Websites > Camera. Set this site to Allow, then reload this page.';
    }

    let extraLine: string | undefined;
    if (isMacDesktop) {
      extraLine =
        'If it is still blocked: System Settings > Privacy & Security > Camera, and switch on your browser.';
    } else if (isWindows) {
      extraLine =
        'If it is still blocked: Settings > Privacy & security > Camera, and turn on camera access for apps and desktop apps.';
    }

    return { instruction, extraLine };
  }, [isOsBlocked]);

  const handleSelectCamera = useCallback(
    async (deviceId: string) => {
      if (!deviceId || deviceId === selectedDeviceId) return;
      setSwitchingCamera(true);
      setUseGenericConstraints(false);
      try {
        const videoEl = webcamRef.current?.video;
        if (videoEl?.srcObject) {
          (videoEl.srcObject as MediaStream)
            .getTracks()
            .forEach((t) => t.stop());
          videoEl.srcObject = null;
        }
      } catch (err) {
        console.warn('Could not stop camera tracks:', err);
      }
      await new Promise((r) => setTimeout(r, 150));
      setSelectedDeviceId(deviceId);
      trackMetric('camera_switched', boothId);
      try {
        localStorage.setItem('sticker_foundry_camera', deviceId);
      } catch {}
      setSwitchingCamera(false);
    },
    [selectedDeviceId, setSelectedDeviceId, boothId]
  );

  const videoConstraints = useMemo< boolean | MediaTrackConstraints>(() => {
    if (useGenericConstraints) return true;
    if (selectedDeviceId) {
      return {
        deviceId: { exact: selectedDeviceId },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      };
    }
    return {
      facingMode: { ideal: 'user' },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    };
  }, [selectedDeviceId, useGenericConstraints]);

  const isMockCamera =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('mock') === '1';

  const [mockFrameUrl, setMockFrameUrl] = useState<string | null>(null);
  const [isCountingDown, setIsCountingDown] = useState(false);
  const [isDecodingUpload, setIsDecodingUpload] = useState(false);
  const [showFlash, setShowFlash] = useState(false);
  const [isNameFocused, setIsNameFocused] = useState(false);
  const [showNameRequiredError, setShowNameRequiredError] = useState(false);
  const [countdownSubtitle, setCountdownSubtitle] = useState('');

  const [timerSeconds, setTimerSecondsState] = useState<0 | 3 | 5>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('sticker_foundry_timer');
      if (saved === '0') return 0;
      if (saved === '5') return 5;
      if (saved === '3') return 3;
    }
    return 3;
  });

  const setTimerSeconds = (sec: 0 | 3 | 5) => {
    setTimerSecondsState(sec);
    if (typeof window !== 'undefined') {
      localStorage.setItem('sticker_foundry_timer', String(sec));
    }
  };

  const handleUploadedPhotoFile = useCallback(
    async (file: File) => {
      if (!file.type || !file.type.startsWith('image/')) {
        setErrorMessage('Please choose a photo (JPG, PNG or HEIC).');
        return;
      }
      if (file.size > 25 * 1024 * 1024) {
        setErrorMessage('This photo is too big. Try another one.');
        return;
      }

      setIsDecodingUpload(true);
      let drawable: CanvasImageSource | null = null;
      let width = 0;
      let height = 0;
      let bitmapToClose: ImageBitmap | null = null;
      const objUrl = URL.createObjectURL(file);

      try {
        if (typeof createImageBitmap !== 'undefined') {
          try {
            const bmp = await createImageBitmap(file, {
              imageOrientation: 'from-image',
            });
            width = bmp.width;
            height = bmp.height;
            drawable = bmp;
            bitmapToClose = bmp;
          } catch {
            const bmp = await createImageBitmap(file);
            width = bmp.width;
            height = bmp.height;
            drawable = bmp;
            bitmapToClose = bmp;
          }
        } else {
          await new Promise<void>((resolve, reject) => {
            const img = new window.Image();
            img.onload = () => {
              width = img.naturalWidth || img.width;
              height = img.naturalHeight || img.height;
              drawable = img;
              resolve();
            };
            img.onerror = () => reject(new Error('Image decode error'));
            img.src = objUrl;
          });
        }
      } catch {
        URL.revokeObjectURL(objUrl);
        setIsDecodingUpload(false);
        setErrorMessage("We couldn't open this photo. Try a JPG or PNG.");
        return;
      } finally {
        URL.revokeObjectURL(objUrl);
      }

      if (!drawable || width <= 0 || height <= 0) {
        bitmapToClose?.close();
        setIsDecodingUpload(false);
        setErrorMessage("We couldn't open this photo. Try a JPG or PNG.");
        return;
      }

      try {
        const maxSide = Math.max(width, height);
        let targetW = width;
        let targetH = height;
        if (maxSide > 1600) {
          const ratio = 1600 / maxSide;
          targetW = Math.max(1, Math.round(width * ratio));
          targetH = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          bitmapToClose?.close();
          setIsDecodingUpload(false);
          setErrorMessage("We couldn't open this photo. Try a JPG or PNG.");
          return;
        }

        ctx.drawImage(drawable, 0, 0, targetW, targetH);
        bitmapToClose?.close();

        const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.92);
        trackMetric('photo_uploaded_file', boothId);
        setCapturedImageSrc(jpegDataUrl);
        setIsCameraActive(false);
        setErrorMessage('');
        setIsDecodingUpload(false);
        handleGenerate(jpegDataUrl, undefined, undefined, false, undefined, {
          eventTheme: booth?.theme,
          themeEvery: booth?.themeEvery,
        });
      } catch {
        bitmapToClose?.close();
        setIsDecodingUpload(false);
        setErrorMessage("We couldn't open this photo. Try a JPG or PNG.");
      }
    },
    [
      setCapturedImageSrc,
      setIsCameraActive,
      setErrorMessage,
      handleGenerate,
      booth?.theme,
      booth?.themeEvery,
      boothId,
    ]
  );

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (includeNameOnStickers && !userName.trim()) {
        setShowNameRequiredError(true);
        document.getElementById('guest-tag')?.focus();
        e.target.value = '';
        return;
      }
      handleUploadedPhotoFile(file);
    }
    e.target.value = '';
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (
        isDecodingUpload ||
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const file = items[i].getAsFile();
          if (file) {
            if (includeNameOnStickers && !userName.trim()) {
              setShowNameRequiredError(true);
              document.getElementById('guest-tag')?.focus();
              return;
            }
            handleUploadedPhotoFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleUploadedPhotoFile, includeNameOnStickers, userName, isDecodingUpload]);

  useEffect(() => {
    if (isMockCamera) {
      setMockFrameUrl(createMockWebcamDataUrl());
    }
  }, [isMockCamera]);

  const playBeep = useCallback((freq = 800, duration = 0.1) => {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = freq;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + duration);
    } catch (err) {
      console.error('Web Audio beep failed', err);
    }
  }, []);

  const playShutterSound = useCallback(() => {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;

      const sampleCount = ctx.sampleRate * 0.08;
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        channel[i] = Math.random() * 2 - 1;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 2500;
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.2, ctx.currentTime);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);

      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(950, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(350, ctx.currentTime + 0.08);
      oscGain.gain.setValueAtTime(0.14, ctx.currentTime);
      oscGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      osc.connect(oscGain);
      oscGain.connect(ctx.destination);

      noise.start();
      osc.start();
      noise.stop(ctx.currentTime + 0.08);
      osc.stop(ctx.currentTime + 0.08);
    } catch (err) {
      console.error('Failed to play synthesized shutter sound', err);
      playBeep(1200, 0.15);
    }
  }, [playBeep]);

  const executeSnap = useCallback(() => {
    playShutterSound();
    setShowFlash(true);
    setTimeout(() => setShowFlash(false), 500);

    let capturedDataUrl: string | null = null;

    if (isMockCamera) {
      capturedDataUrl = createMockWebcamDataUrl();
    } else {
      const video = webcamRef.current?.video;
      if (video && video.videoWidth && video.videoHeight) {
        const parent = video.parentElement;
        const containerW = parent?.clientWidth || video.videoWidth;
        const containerH = parent?.clientHeight || video.videoHeight;
        const containerAspect = containerW / containerH;
        const videoAspect = video.videoWidth / video.videoHeight;

        let sx = 0;
        let sy = 0;
        let sw = video.videoWidth;
        let sh = video.videoHeight;

        if (containerAspect < videoAspect) {
          sw = Math.round(video.videoHeight * containerAspect);
          sx = Math.round((video.videoWidth - sw) / 2);
        } else {
          sh = Math.round(video.videoWidth / containerAspect);
          sy = Math.round((video.videoHeight - sh) / 2);
        }

        const canvas = document.createElement('canvas');
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.translate(canvas.width, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
          capturedDataUrl = canvas.toDataURL('image/jpeg', 0.92);
        }
      }
      if (!capturedDataUrl) {
        capturedDataUrl = webcamRef.current?.getScreenshot() || null;
      }
    }

    if (capturedDataUrl) {
      trackMetric('photo_captured_camera', boothId);
      setCapturedImageSrc(capturedDataUrl);
      setIsCountingDown(false);
      setCountdown(null);
      setIsCameraActive(false);
      handleGenerate(
        capturedDataUrl,
        undefined,
        undefined,
        false,
        undefined,
        {
          eventTheme: booth?.theme,
          themeEvery: booth?.themeEvery,
        }
      );
    } else {
      setTimeout(() => {
        const retryShot = isMockCamera
          ? createMockWebcamDataUrl()
          : webcamRef.current?.getScreenshot();
        if (retryShot) {
          trackMetric('photo_captured_camera', boothId);
          setCapturedImageSrc(retryShot);
          setIsCountingDown(false);
          setCountdown(null);
          setIsCameraActive(false);
          handleGenerate(retryShot, undefined, undefined, false, undefined, {
            eventTheme: booth?.theme,
            themeEvery: booth?.themeEvery,
          });
        } else {
          setIsCountingDown(false);
          setCountdown(null);
          setErrorMessage(
            'Could not capture a frame from your camera. Please check your camera connection and try again.'
          );
        }
      }, 300);
    }
  }, [
    playShutterSound,
    isMockCamera,
    handleGenerate,
    booth?.theme,
    booth?.themeEvery,
    boothId,
    setCapturedImageSrc,
    setCountdown,
    setIsCameraActive,
    setErrorMessage,
  ]);

  const hasSavedPhoto = !!capturedImageSrc && !isCameraActive;

  useEffect(() => {
    if (!isGenerating) {
      setIsCameraActive(true);
    }
  }, [isGenerating, setIsCameraActive]);

  useEffect(() => {
    if (!capturedImageSrc && !isCameraActive) {
      setIsCameraActive(true);
    }
  }, [capturedImageSrc, isCameraActive, setIsCameraActive]);

  const triggerShutter = useCallback(() => {
    if (isGenerating && capturedImageSrc) return;
    if (includeNameOnStickers && !userName.trim()) {
      setShowNameRequiredError(true);
      document.getElementById('guest-tag')?.focus();
      return;
    }
    if (hasSavedPhoto || isCountingDown || countdown !== null) return;

    setErrorMessage('');
    if (timerSeconds === 0) {
      setIsCountingDown(true);
      executeSnap();
    } else {
      setIsCountingDown(true);
      const quips = COUNTDOWN_QUIPS[timerSeconds] || COUNTDOWN_QUIPS[3];
      const quip =
        quips[Math.floor(Math.random() * quips.length)] ||
        'Locating your good side... 🔍';
      setCountdownSubtitle(quip);
      setCountdown(timerSeconds);
      playBeep(600, 0.08);
    }
  }, [
    isGenerating,
    includeNameOnStickers,
    userName,
    capturedImageSrc,
    hasSavedPhoto,
    isCountingDown,
    countdown,
    setErrorMessage,
    timerSeconds,
    executeSnap,
    setCountdown,
    playBeep,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        isDecodingUpload ||
        showKeyDialog ||
        (isGenerating && capturedImageSrc)
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('input, textarea, select, button, a, [role="dialog"]')
      ) {
        return;
      }
      if ((e.code === 'Space' || e.key === ' ') && !isNameFocused) {
        e.preventDefault();
        if (hasSavedPhoto) return;
        if (cameraStatus === 'needs-permission' || cameraStatus === 'busy') {
          handleRetryCamera();
          return;
        }
        if (includeNameOnStickers && !userName.trim()) {
          setShowNameRequiredError(true);
          document.getElementById('guest-tag')?.focus();
          return;
        }
        if (
          cameraStatus === 'denied' ||
          cameraStatus === 'none' ||
          cameraStatus === 'unsupported'
        ) {
          fileInputRef.current?.click();
          return;
        }
        triggerShutter();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    triggerShutter,
    isNameFocused,
    isGenerating,
    includeNameOnStickers,
    userName,
    cameraStatus,
    capturedImageSrc,
    hasSavedPhoto,
    handleRetryCamera,
    isDecodingUpload,
    showKeyDialog,
  ]);

  useEffect(() => {
    if (countdown === null) return;
    if (typeof countdown === 'number' && countdown > 1) {
      const t = setTimeout(() => {
        const nextVal = countdown - 1;
        const quips = COUNTDOWN_QUIPS[nextVal];
        if (quips) {
          setCountdownSubtitle(
            quips[Math.floor(Math.random() * quips.length)]
          );
        }
        setCountdown(nextVal);
        playBeep(600, 0.08);
      }, 900);
      return () => clearTimeout(t);
    } else if (countdown === 1) {
      const t = setTimeout(() => {
        const excl =
          SNAP_EXCLAMATIONS[
            Math.floor(Math.random() * SNAP_EXCLAMATIONS.length)
          ];
        setCountdown(excl);
        setCountdownSubtitle('Capturing greatness... 📸');
        playBeep(850, 0.1);
      }, 900);
      return () => clearTimeout(t);
    } else if (typeof countdown === 'string') {
      const t = setTimeout(() => {
        executeSnap();
      }, 800);
      return () => clearTimeout(t);
    }
  }, [countdown, setCountdown, playBeep, executeSnap]);

  return (
    <motion.div
      key="screen-welcome"
      className="w-full app-vh safe-pad !pb-[env(safe-area-inset-bottom,0px)] flex flex-col justify-between z-10 text-center overflow-hidden"
    >
      <div className="w-full z-50 shrink-0">
        <Header
          onNext={
            stickerHistory.length > 0 || finalStickerUrls.length > 0
              ? () => setAppState('SUCCESS')
              : undefined
          }
          nextLabel="Back to stickers"
        />
      </div>

      <div className="flex-1 min-h-0 w-full max-w-5xl mx-auto px-3 pt-2.5 sm:pt-3.5 pb-9 sm:pb-11 flex flex-col lg:landscape:flex-row lg:landscape:items-stretch lg:landscape:gap-6 items-center justify-between overflow-y-auto overflow-x-hidden">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={onFileChange}
          className="hidden"
        />

        <div className="flex-1 min-h-[46dvh] sm:min-h-[220px] w-full max-w-[720px] relative rounded-none overflow-hidden dm-panel border border-[var(--faint)] bg-[#141414] flex items-center justify-center mx-auto">
          {isGenerating && capturedImageSrc ? (
            <div className="w-full h-full relative z-10 flex flex-col items-center justify-center select-none bg-black">
              <img
                src={capturedImageSrc}
                className="w-full h-full object-contain flex-1 min-h-0 opacity-50"
                alt="Captured Photo"
              />
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 p-4">
                <RefreshCw className="w-8 h-8 animate-spin text-[#c6ff00]" />
                <div className="bg-black/75 border border-[var(--faint)] px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-[#f1f1ec]">
                  {stickerRows.length > 0
                    ? `Generating stickers ${completedCount}/${totalCount}`
                    : 'Preparing photo...'}
                </div>
              </div>
            </div>
          ) : hasSavedPhoto && capturedImageSrc ? (
            <div className="w-full h-full relative z-10 flex flex-col items-center justify-center select-none bg-black">
              <img
                src={capturedImageSrc}
                className="w-full h-full object-contain flex-1 min-h-0"
                alt="Uploaded Image"
              />
              <div className="absolute top-3 right-3 z-30">
                <button
                  onClick={() => setIsCameraActive(true)}
                  className="btn-secondary !py-1 !px-2.5 !text-xs gap-1.5"
                >
                  <RefreshCw size={12} /> RETAKE PICTURE
                </button>
              </div>
            </div>
          ) : isMockCamera ? (
            <div className="w-full h-full relative z-10 flex items-center justify-center select-none">
              {mockFrameUrl ? (
                <img
                  src={mockFrameUrl}
                  className="w-full h-full object-contain"
                  alt="Mock Camera Feed"
                />
              ) : (
                <div className="w-full h-full bg-black/40 flex items-center justify-center" />
              )}
              <div className="absolute bottom-2.5 left-2.5 bg-[#141414] border border-[var(--faint)] px-2 py-0.5 flex items-center gap-1.5 text-xs text-[#f1f1ec] font-mono uppercase tracking-wider z-20">
                <VideoOff size={10} className="text-[#ff4d3d]" />
                <span>SIMULATION ACTIVE</span>
              </div>
            </div>
          ) : cameraStatus === 'checking' ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-black/80">
              <RefreshCw className="w-6 h-6 animate-spin text-[#c6ff00]" />
              <span className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)]">
                Checking camera...
              </span>
            </div>
          ) : cameraStatus === 'needs-permission' ? (
            <div className="w-full h-full flex flex-col items-center justify-start overflow-y-auto text-center p-5 sm:p-6 bg-black/80 z-20 select-none">
              <div className="my-auto flex flex-col items-center gap-4">
                <div className="w-12 h-12 border border-[var(--faint)] bg-black/40 flex items-center justify-center text-[#c6ff00] shrink-0">
                  <Camera size={24} />
                </div>
                <div className="flex flex-col gap-1 max-w-sm">
                  <p className="font-display text-2xl uppercase text-[#f1f1ec] leading-none">
                    Allow camera to take your photo
                  </p>
                  <p className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)]">
                    Take your picture directly on your device to create custom
                    stickers.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRetryCamera}
                  className="btn-primary mt-2"
                >
                  <span className="btn-primary-inner text-base gap-2">
                    <Camera size={16} />
                    <span>TURN ON CAMERA</span>
                  </span>
                </button>
              </div>
            </div>
          ) : cameraStatus === 'busy' ? (
            <div className="w-full h-full flex flex-col items-center justify-start overflow-y-auto text-center p-5 sm:p-6 bg-black/80 z-20">
              <div className="my-auto flex flex-col items-center gap-3">
                <div className="w-12 h-12 border border-[var(--faint)] bg-black/40 flex items-center justify-center text-[#c6ff00] shrink-0">
                  <VideoOff size={24} />
                </div>
                <div className="flex flex-col gap-1 max-w-sm">
                  <p className="font-mono text-xs uppercase tracking-wider text-[#f1f1ec] leading-relaxed">
                    Your camera is being used by another app (for example Zoom,
                    Teams or FaceTime). Close it, then tap Try again.
                  </p>
                </div>
                <div className="flex flex-col items-center gap-2 mt-2">
                  <button
                    type="button"
                    onClick={handleRetryCamera}
                    className="btn-primary"
                  >
                    <span className="btn-primary-inner text-sm gap-2">
                      <RefreshCw size={14} />
                      <span>TRY AGAIN</span>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          ) : cameraStatus === 'denied' ? (
            <div className="w-full h-full flex flex-col items-center justify-start overflow-y-auto text-center px-3 pt-5 pb-4 sm:px-4 sm:pt-6 sm:pb-5 bg-black/85 z-20">
              <div className="my-auto flex flex-col items-center gap-2 w-full max-w-md">
                <div className="w-8 h-8 sm:w-10 sm:h-10 border border-[#ff4d3d]/30 bg-black/40 flex items-center justify-center text-[#ff4d3d] shrink-0">
                  <VideoOff size={18} />
                </div>
                <div className="flex flex-col gap-1 max-w-md">
                  <p className="font-display text-lg sm:text-xl uppercase text-[#ff4d3d] leading-none">
                    {isOsBlocked
                      ? 'System blocked camera access'
                      : 'Your camera is blocked for this site.'}
                  </p>
                  <div className="bg-black/50 border border-[var(--faint)] p-2.5 font-mono text-xs text-[#f1f1ec] my-1 text-center">
                    <p className="font-mono text-xs uppercase text-[#c6ff00] break-words">
                      {cameraHelpCopy.instruction}
                    </p>
                    {cameraHelpCopy.extraLine && (
                      <p className="font-mono text-xs uppercase text-[var(--on-surface-variant)] mt-1.5 pt-1.5 border-t border-[var(--faint)] whitespace-normal break-words">
                        {cameraHelpCopy.extraLine}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="btn-secondary !text-xs font-mono !py-1.5 !px-3 inline-flex items-center gap-1.5"
                      >
                        <RefreshCw size={12} />
                        <span>Reload page</span>
                      </button>
                      {isInIframe && (
                        <a
                          href={
                            typeof window !== 'undefined'
                              ? window.location.href
                              : '#'
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary !text-xs font-mono !py-1.5 !px-3 inline-flex items-center gap-1.5 text-[#c6ff00] border-[#c6ff00]/40"
                        >
                          <ExternalLink size={12} />
                          <span>Open in New Tab</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-1 mt-0.5">
                  <button
                    type="button"
                    onClick={handleRetryCamera}
                    className="btn-primary"
                  >
                    <span className="btn-primary-inner text-xs sm:text-sm gap-2">
                      <RefreshCw size={14} />
                      <span>TRY AGAIN</span>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          ) : cameraStatus === 'none' ? (
            <div className="w-full h-full flex flex-col items-center justify-start overflow-y-auto text-center p-5 sm:p-6 bg-black/80 z-20">
              <div className="my-auto flex flex-col items-center gap-3">
                <div className="w-12 h-12 border border-[var(--faint)] bg-black/40 flex items-center justify-center text-[#f1f1ec] shrink-0">
                  <VideoOff size={24} />
                </div>
                <p className="font-display text-2xl uppercase text-[#f1f1ec] leading-none">
                  No camera found
                </p>
                <p className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)] max-w-xs">
                  We couldn&apos;t detect a camera on this device. You can
                  upload a photo using the green button below.
                </p>
              </div>
            </div>
          ) : cameraStatus === 'unsupported' ? (
            <div className="w-full h-full flex flex-col items-center justify-start overflow-y-auto text-center p-5 sm:p-6 bg-black/80 z-20">
              <div className="my-auto flex flex-col items-center gap-3">
                <div className="w-12 h-12 border border-[var(--faint)] bg-black/40 flex items-center justify-center text-[#c6ff00] shrink-0">
                  <CircleAlert size={24} />
                </div>
                <div className="flex flex-col gap-1 max-w-sm">
                  <p className="font-display text-2xl uppercase text-[#f1f1ec] leading-none">
                    Camera not supported
                  </p>
                  <p className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)]">
                    This browser can&apos;t open the camera. You can upload a
                    photo using the green button below.
                  </p>
                </div>
              </div>
            </div>
          ) : switchingCamera ? (
            <div className="w-full h-full flex flex-col items-center justify-center bg-black/90 sm:max-h-[57vh] sm:py-16 gap-3">
              <RefreshCw className="w-6 h-6 animate-spin text-[#c6ff00]" />
              <span className="font-mono text-xs uppercase tracking-wider text-[var(--on-surface-variant)]">
                Switching camera...
              </span>
            </div>
          ) : (
            <Webcam
              key={`${selectedDeviceId || 'default'}-${useGenericConstraints}`}
              audio={false}
              muted={true}
              playsInline={true}
              ref={webcamRef}
              screenshotFormat="image/jpeg"
              videoConstraints={videoConstraints}
              onUserMedia={(stream) => {
                setCameraStatus('ready');
                refreshDevices();
                setErrorMessage('');
                try {
                  const track = stream?.getVideoTracks?.()?.[0];
                  const actualId = track?.getSettings?.()?.deviceId;
                  if (
                    actualId &&
                    selectedDeviceId &&
                    actualId !== selectedDeviceId
                  ) {
                    console.warn(
                      `Camera device mismatch: requested ${selectedDeviceId}, actual ${actualId}`
                    );
                    setSelectedDeviceId(actualId);
                    try {
                      localStorage.setItem('sticker_foundry_camera', actualId);
                    } catch {}
                  }
                } catch (err) {
                  console.warn('Could not read actual deviceId:', err);
                }
              }}
              onUserMediaError={async (err: any) => {
                console.warn('Camera media error:', err);
                const errName = err?.name || '';
                if (
                  errName === 'OverconstrainedError' ||
                  errName === 'NotFoundError' ||
                  errName === 'ConstraintNotSatisfiedError'
                ) {
                  if (selectedDeviceId) {
                    setSelectedDeviceId('');
                    try {
                      localStorage.removeItem('sticker_foundry_camera');
                    } catch {}
                    await refreshDevices();
                    setCameraFallbackToast(
                      "That camera isn't available. Using the default camera."
                    );
                    setTimeout(() => setCameraFallbackToast(null), 3000);
                    return;
                  }
                  if (!useGenericConstraints) {
                    setUseGenericConstraints(true);
                    return;
                  }
                }
                await handleCameraError(err);
              }}
              className="w-full h-full object-cover"
              disablePictureInPicture={true}
              forceScreenshotSourceSize={true}
              imageSmoothing={true}
              mirrored={true}
              screenshotQuality={0.92}
            />
          )}

          {cameraFallbackToast && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-[#141414] border border-[#c6ff00] text-[#f1f1ec] px-4 py-2 font-mono text-xs uppercase tracking-wider text-center shadow-lg pointer-events-none">
              {cameraFallbackToast}
            </div>
          )}

          {!hasSavedPhoto &&
            !switchingCamera &&
            (cameraStatus === 'ready' || isMockCamera) && (
              <div className="absolute inset-0 z-20 border border-[var(--faint)] flex flex-col justify-between p-3 pointer-events-none">
                <div className="flex justify-between items-start w-full gap-2 z-30">
                  <div className="absolute left-3 top-3 w-3 h-3 border-l border-t border-[var(--faint)]" />
                  <div className="absolute right-3 top-3 w-3 h-3 border-r border-t border-[var(--faint)]" />

                  <div className="flex items-center gap-1.5 pointer-events-auto">
                    {!isCountingDown && (
                      <div className="segmented-track pointer-events-auto">
                        <button
                          type="button"
                          onClick={() => setTimerSeconds(0)}
                          className={`segmented-cell ${
                            timerSeconds === 0 ? 'active' : ''
                          }`}
                          title="No timer (Instant snap)"
                        >
                          OFF
                        </button>
                        <button
                          type="button"
                          onClick={() => setTimerSeconds(3)}
                          className={`segmented-cell ${
                            timerSeconds === 3 ? 'active' : ''
                          }`}
                          title="3 second timer"
                        >
                          3S
                        </button>
                        <button
                          type="button"
                          onClick={() => setTimerSeconds(5)}
                          className={`segmented-cell ${
                            timerSeconds === 5 ? 'active' : ''
                          }`}
                          title="5 second timer"
                        >
                          5S
                        </button>
                      </div>
                    )}

                    {capturedImageSrc && !isCountingDown && (
                      <button
                        type="button"
                        onClick={() => setIsCameraActive(false)}
                        className="btn-secondary !py-1 !px-2.5 !text-xs gap-1.5"
                      >
                        <ImageIcon size={12} /> KEEP PHOTO
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 pointer-events-auto ml-auto">
                    {!isMockCamera && devices.length > 1 && !isCountingDown && (
                      <div className="border border-[var(--faint)] bg-[#141414] px-2 py-0.5 pointer-events-auto">
                        <select
                          className="bg-transparent border-0 text-xs font-mono uppercase text-[#f1f1ec] outline-none cursor-pointer max-w-[120px]"
                          value={selectedDeviceId}
                          onChange={(e) => handleSelectCamera(e.target.value)}
                        >
                          {devices.map((dev, idx) => (
                            <option
                              key={dev.deviceId || idx}
                              value={dev.deviceId}
                              className="bg-[#141414] text-[#f1f1ec] font-mono text-xs"
                            >
                              {dev.label || `Camera ${idx + 1}`}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex justify-center items-end w-full h-full relative">
                  <div className="absolute left-3 bottom-3 w-3 h-3 border-l border-b border-[var(--faint)] pointer-events-none" />
                  <div className="absolute right-3 bottom-3 w-3 h-3 border-r border-b border-[var(--faint)] pointer-events-none" />

                  {!isCountingDown && (
                    <div className="pointer-events-auto pb-3 z-30">
                      <button
                        type="button"
                        onClick={() => {
                          if (includeNameOnStickers && !userName.trim()) {
                            setShowNameRequiredError(true);
                            document.getElementById('guest-tag')?.focus();
                            return;
                          }
                          triggerShutter();
                        }}
                        disabled={isCountingDown || countdown !== null}
                        className="btn-shutter cursor-pointer"
                        title="Take photo"
                        aria-label="Take photo"
                      >
                        <span className="btn-shutter-inner">
                          <Camera size={26} className="text-[#0a0a0a]" />
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

          {showFlash && (
            <motion.div
              initial={{ opacity: 1 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="absolute inset-0 bg-white z-50 pointer-events-none"
            />
          )}

          {countdown !== null && (
            <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center z-30 select-none pointer-events-none p-4 text-center">
              <motion.div
                key={String(countdown) + countdownSubtitle}
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 1.2, opacity: 0 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
                className="flex flex-col items-center justify-center gap-1 max-w-[320px]"
              >
                <span className="font-display text-7xl sm:text-9xl text-[#c6ff00] leading-none">
                  {countdown}
                </span>
                {countdownSubtitle && (
                  <span className="font-mono text-xs uppercase tracking-widest text-[#f1f1ec] mt-2">
                    {countdownSubtitle}
                  </span>
                )}
              </motion.div>
            </div>
          )}

          {isDecodingUpload && (
            <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-4 text-center z-40 select-none">
              <ParticleOrb variant="retrying" size={72} className="mb-2" />
              <span className="font-mono text-xs uppercase font-bold text-[#f1f1ec] mb-1">
                Preparing your photo...
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col items-center justify-center w-full max-w-[720px] lg:landscape:w-[380px] lg:landscape:max-w-[380px] lg:landscape:shrink-0 gap-2 px-2 shrink-0 z-30 my-1">
          {isGenerating && capturedImageSrc ? (
            <div className="w-full flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setAppState('SUCCESS')}
                disabled={finalStickerUrls.length === 0}
                className="btn-primary w-full !py-2.5 sm:!py-3"
              >
                <span className="btn-primary-inner text-base sm:text-lg">
                  <Sparkles size={18} className="shrink-0" />
                  <span>VIEW STICKERS</span>
                </span>
              </button>
              <button
                type="button"
                onClick={retakePhoto}
                className="btn-secondary w-full !text-xs font-mono !py-2 sm:py-2.5 px-2 flex items-center justify-center gap-1.5"
              >
                <RefreshCw size={14} className="shrink-0" />
                <span>Retake photo (cancels generation)</span>
              </button>
            </div>
          ) : (
            <>
              <div className="w-full text-left">
                <div className="relative w-full">
                  <input
                    id="guest-tag"
                    name="guest-tag"
                    type="text"
                    required={includeNameOnStickers}
                    aria-required={includeNameOnStickers ? 'true' : 'false'}
                    maxLength={30}
                    placeholder={
                      includeNameOnStickers
                        ? 'Enter your name for stickers'
                        : 'What should we call you? (optional)'
                    }
                    value={userName}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="words"
                    spellCheck={false}
                    inputMode="text"
                    enterKeyHint="done"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-form-type="other"
                    aria-label="What should we call you?"
                    aria-invalid={showNameRequiredError ? 'true' : 'false'}
                    aria-describedby={
                      showNameRequiredError ? 'guest-tag-error' : undefined
                    }
                    onChange={(e) => {
                      setUserName(e.target.value);
                      if (e.target.value.trim()) {
                        setShowNameRequiredError(false);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                    onFocus={(e) => {
                      setIsNameFocused(true);
                      scrollFieldIntoView(e.currentTarget);
                    }}
                    onBlur={() => {
                      setIsNameFocused(false);
                      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
                    }}
                    className={`w-full bg-transparent border-0 border-b ${
                      showNameRequiredError
                        ? 'border-b-2 border-b-[#ff4d3d]'
                        : 'border-b border-b-[var(--faint)] focus:border-b-2 focus:border-b-[#c6ff00]'
                    } py-1.5 pl-1 ${
                      userName ? 'pr-28' : 'pr-24'
                    } text-[#f1f1ec] placeholder:text-[var(--on-surface-variant)] font-display text-base sm:text-xl uppercase tracking-wider text-left transition-colors outline-none`}
                  />

                  <div className="absolute right-0.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {userName && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserName('');
                          document.getElementById('guest-tag')?.focus();
                        }}
                        className="p-1 text-[var(--on-surface-variant)] hover:text-[#f1f1ec] cursor-pointer"
                        aria-label="Clear name"
                        title="Clear name"
                      >
                        <X size={14} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const next = !includeNameOnStickers;
                        setIncludeNameOnStickers(next);
                        if (!next) setShowNameRequiredError(false);
                      }}
                      aria-pressed={includeNameOnStickers}
                      title={
                        includeNameOnStickers
                          ? 'Name will appear on stickers (tap to turn off)'
                          : "Name won't appear on stickers (tap to turn on)"
                      }
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-mono text-[10px] uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                        includeNameOnStickers
                          ? 'border-[#c6ff00]/40 bg-[#c6ff00]/10 text-[#c6ff00]'
                          : 'border-[var(--faint)] bg-transparent text-[var(--on-surface-variant)] hover:text-[#f1f1ec]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          includeNameOnStickers
                            ? 'bg-[#c6ff00]'
                            : 'border border-[var(--on-surface-variant)]'
                        }`}
                      />
                      <span>On stickers</span>
                    </button>
                  </div>
                </div>

                {showNameRequiredError && (
                  <p
                    id="guest-tag-error"
                    className="font-mono text-xs uppercase tracking-wider text-[#ff4d3d] mt-1 px-1 text-left font-bold whitespace-normal break-words"
                  >
                    Please enter your name for the stickers, or turn off &quot;On
                    stickers&quot;
                  </p>
                )}
              </div>

              <div className="w-full px-1 relative flex flex-col items-center gap-1.5">
                <div className="flex flex-row items-center justify-center gap-2 w-full">
                  {hasSavedPhoto && capturedImageSrc && (
                    <button
                      type="button"
                      onClick={() => {
                        if (includeNameOnStickers && !userName.trim()) {
                          setShowNameRequiredError(true);
                          document.getElementById('guest-tag')?.focus();
                          return;
                        }
                        handleGenerate(
                          capturedImageSrc,
                          undefined,
                          undefined,
                          false,
                          undefined,
                          {
                            eventTheme: booth?.theme,
                            themeEvery: booth?.themeEvery,
                          }
                        );
                      }}
                      disabled={isDecodingUpload}
                      className="btn-primary flex-1 min-w-0 !py-2.5 sm:!py-3"
                    >
                      <span className="btn-primary-inner text-base sm:text-lg">
                        <Sparkles size={18} className="shrink-0" />
                        <span>GENERATE STICKERS</span>
                      </span>
                    </button>
                  )}

                  {(cameraStatus === 'denied' ||
                    cameraStatus === 'none' ||
                    cameraStatus === 'unsupported') &&
                  !hasSavedPhoto ? (
                    <button
                      type="button"
                      disabled={isDecodingUpload}
                      onClick={() => {
                        if (includeNameOnStickers && !userName.trim()) {
                          setShowNameRequiredError(true);
                          document.getElementById('guest-tag')?.focus();
                          return;
                        }
                        fileInputRef.current?.click();
                      }}
                      className="btn-primary flex-1 min-w-0 !py-2.5 sm:!py-3"
                    >
                      <span className="btn-primary-inner text-base sm:text-lg">
                        <CloudUpload size={18} className="shrink-0" />
                        <span>UPLOAD A PHOTO</span>
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isDecodingUpload}
                      aria-label="Upload a photo instead"
                      title="Upload a photo instead"
                      onClick={() => {
                        if (includeNameOnStickers && !userName.trim()) {
                          setShowNameRequiredError(true);
                          document.getElementById('guest-tag')?.focus();
                          return;
                        }
                        fileInputRef.current?.click();
                      }}
                      className="btn-icon w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <CloudUpload size={18} className="shrink-0" />
                    </button>
                  )}

                  <button
                    ref={keyBtnRef}
                    type="button"
                    aria-label={
                      savedByok ? 'Using your own key' : 'Use your own key'
                    }
                    title={
                      savedByok ? 'Using your own key' : 'Use your own key'
                    }
                    onClick={() => {
                      setShowKeyDialog((prev) => {
                        const next = !prev;
                        if (next) {
                          setByokDraft(getByokKey());
                          setShowByokPlain(false);
                        }
                        return next;
                      });
                    }}
                    className={`relative w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 inline-flex items-center justify-center transition-all cursor-pointer border ${
                      savedByok
                        ? 'bg-[#c6ff00]/15 border-[#c6ff00] text-[#c6ff00] hover:bg-[#c6ff00]/25 shadow-[0_0_12px_rgba(198,255,0,0.18)]'
                        : 'bg-[#141414] border-[var(--faint)] text-[#f1f1ec] hover:border-[#c6ff00] hover:text-[#c6ff00] hover:bg-[#1a1a1a]'
                    }`}
                  >
                    <KeyRound size={18} className="text-[#c6ff00] shrink-0" />
                    {savedByok && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#c6ff00] animate-pulse" />
                    )}
                  </button>
                </div>

                <p className="font-mono text-[7px] sm:text-[8px] normal-case tracking-normal text-[var(--on-surface-variant)] opacity-80 text-center leading-[1.15] whitespace-normal break-words">
                  Photos are processed by Google AI to create stickers and
                  aren&apos;t stored by this app. Don&apos;t photograph
                  confidential items or children.
                </p>

                {showKeyDialog && (
                  <div
                    role="dialog"
                    aria-label="Gemini API key"
                    className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,340px)] dm-panel bg-[#141414] border border-[var(--faint)] p-3 text-left text-[#f1f1ec] shadow-2xl"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-[var(--hair)]">
                      <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#f1f1ec]">
                        Gemini API key
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-xs uppercase tracking-wider ${
                            savedByok
                              ? 'text-[#c6ff00]'
                              : 'text-[var(--on-surface-variant)]'
                          }`}
                        >
                          {savedByok ? 'Custom active' : 'Default key'}
                        </span>
                        <button
                          type="button"
                          onClick={closeKeyDialog}
                          className="w-7 h-7 flex items-center justify-center border border-[var(--faint)] bg-[#0a0a0a] text-[var(--on-surface-variant)] hover:text-[#c6ff00] hover:border-[#c6ff00] transition-colors cursor-pointer shrink-0"
                          aria-label="Close Gemini API key dialog"
                          title="Close"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="relative mt-2.5 flex items-center">
                      <input
                        ref={keyInputRef}
                        type={showByokPlain ? 'text' : 'password'}
                        aria-label="Gemini API key"
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        data-1p-ignore="true"
                        data-lpignore="true"
                        data-form-type="other"
                        value={byokDraft}
                        onChange={(e) => setByokDraft(e.target.value)}
                        placeholder="AQ..."
                        className="font-mono text-xs bg-[#0a0a0a] border border-[var(--faint)] focus:border-[#c6ff00] text-[#f1f1ec] placeholder:text-[var(--on-surface-variant)] px-2.5 py-1.5 w-full rounded-none pr-8 outline-none"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            saveKey();
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowByokPlain(!showByokPlain)}
                        className="absolute right-2 text-[var(--on-surface-variant)] hover:text-[#f1f1ec] p-0.5 cursor-pointer"
                        title={showByokPlain ? 'Hide key' : 'Show key'}
                      >
                        {showByokPlain ? (
                          <EyeOff size={13} />
                        ) : (
                          <Eye size={13} />
                        )}
                      </button>
                    </div>

                    <p className="mt-2 font-mono text-xs text-[var(--on-surface-variant)] leading-relaxed whitespace-normal break-words">
                      Only use your own key on your own device. It is kept in
                      this tab and sent only to make your stickers.
                    </p>

                    <div className="mt-2.5 pt-2 border-t border-[var(--hair)] flex items-center justify-end gap-2">
                      {(savedByok || byokDraft) && (
                        <button
                          type="button"
                          onClick={clearKey}
                          className="btn-secondary !py-1 !px-2.5 !text-xs"
                        >
                          Clear
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={saveKey}
                        className="btn-primary btn-sm !py-1 !px-3 !text-xs"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          <FooterBadges variant="inline" />
        </div>
      </div>

      <div className="w-full h-7 sm:h-9 bg-[#c6ff00] text-[#0a0a0a] overflow-hidden flex items-center select-none shrink-0 z-20 border-t border-[#0a0a0a]">
        <div className="flex w-max ticker-track font-display text-[15px] sm:text-[18px] tracking-normal uppercase leading-none whitespace-nowrap">
          <span className="inline-block px-2">{tickerContent}</span>
          <span className="inline-block px-2">{tickerContent}</span>
        </div>
      </div>
    </motion.div>
  );
}
