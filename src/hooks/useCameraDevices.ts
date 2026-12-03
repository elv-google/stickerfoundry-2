import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppContext } from '../contexts/AppContext';

export type CameraStatus =
  | 'checking'
  | 'ready'
  | 'needs-permission'
  | 'busy'
  | 'denied'
  | 'none'
  | 'unsupported';

let cachedStatus: CameraStatus | null = null;
let cachedDevices: MediaDeviceInfo[] = [];
let cameraGranted = (() => {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem('sticker_foundry_camera_granted') === 'true';
  } catch {
    return false;
  }
})();

export function useCameraDevices() {
  const { selectedDeviceId, setSelectedDeviceId } = useAppContext();
  const [devices, setDevicesState] =
    useState<MediaDeviceInfo[]>(cachedDevices);

  const initialStatus: CameraStatus =
    cameraGranted || (cachedStatus === 'ready' && cachedDevices.length > 0)
      ? 'ready'
      : 'checking';

  const statusRef = useRef<CameraStatus>(initialStatus);
  const [cameraStatus, setCameraStatusState] =
    useState<CameraStatus>(initialStatus);
  const [isOsBlocked, setIsOsBlocked] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [rawErrorMessage, setRawErrorMessage] = useState('');
  const permissionStatusRef = useRef<PermissionStatus | null>(null);

  const setDevices = useCallback((list: MediaDeviceInfo[]) => {
    cachedDevices = list;
    setDevicesState(list);
  }, []);

  const setCameraStatus = useCallback((next: CameraStatus) => {
    statusRef.current = next;
    if (next === 'ready') {
      cameraGranted = true;
      try {
        sessionStorage.setItem('sticker_foundry_camera_granted', 'true');
      } catch {}
      cachedStatus = 'ready';
    } else if (next === 'denied' || next === 'none') {
      if (next === 'denied') {
        cameraGranted = false;
        try {
          sessionStorage.removeItem('sticker_foundry_camera_granted');
        } catch {}
      }
      cachedStatus = null;
      cachedDevices = [];
      setDevicesState([]);
    } else {
      cachedStatus = next;
    }
    setCameraStatusState(next);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsInIframe(window.self !== window.top);
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('unsupported');
      return;
    }

    try {
      if (!navigator.mediaDevices.enumerateDevices) {
        setCameraStatus('unsupported');
        return;
      }

      const allVideo = (await navigator.mediaDevices.enumerateDevices()).filter(
        (d) => d.kind === 'videoinput'
      );
      const withId = allVideo.filter((d) => !!d.deviceId);
      const finalDevices = withId.length > 0 ? withId : allVideo;
      setDevices(finalDevices);

      let permState: PermissionState | null = null;
      if (permissionStatusRef.current) {
        permState = permissionStatusRef.current.state;
      } else {
        try {
          if (navigator.permissions?.query) {
            const perm = await navigator.permissions.query({
              name: 'camera' as PermissionName,
            });
            permissionStatusRef.current = perm;
            permState = perm.state;
          }
        } catch {}
      }

      if (permState === 'denied') {
        cameraGranted = false;
        try {
          sessionStorage.removeItem('sticker_foundry_camera_granted');
        } catch {}
        setCameraStatus('denied');
      } else if (
        allVideo.length === 0 &&
        !cameraGranted &&
        statusRef.current !== 'ready'
      ) {
        setCameraStatus('none');
      } else if (
        permState === 'granted' ||
        cameraGranted ||
        statusRef.current === 'ready'
      ) {
        cameraGranted = true;
        try {
          sessionStorage.setItem('sticker_foundry_camera_granted', 'true');
        } catch {}
        setCameraStatus('ready');
        setIsOsBlocked(false);
      } else if (permState === 'prompt' || withId.length === 0) {
        setCameraStatus('needs-permission');
      } else {
        setCameraStatus('ready');
      }

      if (finalDevices.length > 0) {
        let savedId: string | null = null;
        try {
          savedId = localStorage.getItem('sticker_foundry_camera');
        } catch {}
        const savedValid =
          savedId && finalDevices.some((d) => d.deviceId === savedId);
        const currentValid = finalDevices.some(
          (d) => d.deviceId === selectedDeviceId
        );

        if (savedValid && savedId) {
          if (selectedDeviceId !== savedId) {
            setSelectedDeviceId(savedId);
          }
        } else if (!currentValid && selectedDeviceId) {
          setSelectedDeviceId('');
        }
      }
    } catch (err) {
      console.error('Error enumerating devices', err);
    }
  }, [selectedDeviceId, setSelectedDeviceId, setCameraStatus, setDevices]);

  const handleCameraError = useCallback(
    async (err: any): Promise<CameraStatus> => {
      const name = typeof err === 'string' ? err : err?.name || '';
      const message = typeof err === 'string' ? '' : err?.message || '';
      setRawErrorMessage(message || name);

      let permState: PermissionState | null =
        permissionStatusRef.current?.state || null;
      if (!permState && typeof navigator !== 'undefined' && navigator.permissions?.query) {
        try {
          permState = (
            await navigator.permissions.query({
              name: 'camera' as PermissionName,
            })
          ).state;
        } catch {}
      }

      const lowerMsg = message.toLowerCase();
      const systemDenied =
        lowerMsg.includes('system') || lowerMsg.includes('denied by system');
      const browserGranted = permState === 'granted';

      if (name === 'NotAllowedError' || name === 'SecurityError') {
        cameraGranted = false;
        try {
          sessionStorage.removeItem('sticker_foundry_camera_granted');
        } catch {}
        setIsOsBlocked(systemDenied || browserGranted);
        setCameraStatus('denied');
        return 'denied';
      }

      if (name === 'NotReadableError' || name === 'AbortError') {
        setCameraStatus('busy');
        return 'busy';
      }

      if (name === 'NotFoundError') {
        setCameraStatus('none');
        return 'none';
      }

      if (
        name === 'OverconstrainedError' ||
        name === 'ConstraintNotSatisfiedError'
      ) {
        try {
          if (
            typeof navigator !== 'undefined' &&
            navigator.mediaDevices?.getUserMedia
          ) {
            const stream = await navigator.mediaDevices.getUserMedia({
              video: true,
            });
            stream.getTracks().forEach((t) => t.stop());
            await new Promise((r) => setTimeout(r, 150));
            await refreshDevices();
            setCameraStatus('ready');
            setIsOsBlocked(false);
            return 'ready';
          }
        } catch (fallbackErr: any) {
          const fbName =
            typeof fallbackErr === 'string'
              ? fallbackErr
              : fallbackErr?.name || '';
          if (fbName === 'NotAllowedError' || fbName === 'SecurityError') {
            setIsOsBlocked(browserGranted);
            setCameraStatus('denied');
            return 'denied';
          }
          if (fbName === 'NotReadableError' || fbName === 'AbortError') {
            setCameraStatus('busy');
            return 'busy';
          }
          if (fbName === 'NotFoundError' || fbName === 'OverconstrainedError') {
            setCameraStatus('none');
            return 'none';
          }
          setCameraStatus('denied');
          return 'denied';
        }
      }

      setCameraStatus('denied');
      return 'denied';
    },
    [refreshDevices, setCameraStatus]
  );

  useEffect(() => {
    let mounted = true;
    let cleanupPerm: (() => void) | undefined;

    const init = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        if (mounted) setCameraStatus('unsupported');
        return undefined;
      }

      let perm: PermissionStatus | null = null;
      try {
        if (navigator.permissions?.query) {
          perm = await navigator.permissions.query({
            name: 'camera' as PermissionName,
          });
          if (mounted) permissionStatusRef.current = perm;
        }
      } catch {}

      const onPermChange = () => {
        if (!perm || !mounted) return;
        if (perm.state === 'denied') {
          cameraGranted = false;
          try {
            sessionStorage.removeItem('sticker_foundry_camera_granted');
          } catch {}
          setCameraStatus('denied');
        } else if (perm.state === 'prompt') {
          if (!cameraGranted && statusRef.current !== 'ready') {
            setCameraStatus('needs-permission');
          }
        } else if (perm.state === 'granted') {
          cameraGranted = true;
          try {
            sessionStorage.setItem('sticker_foundry_camera_granted', 'true');
          } catch {}
          setCameraStatus('ready');
          refreshDevices();
        }
      };

      if (perm) {
        perm.addEventListener('change', onPermChange);
      }
      if (mounted) {
        await refreshDevices();
      }
      return () => {
        perm?.removeEventListener('change', onPermChange);
      };
    };

    init().then((fn) => {
      cleanupPerm = fn;
    });

    const onDeviceChange = () => {
      refreshDevices();
    };

    navigator?.mediaDevices?.addEventListener?.('devicechange', onDeviceChange);

    return () => {
      mounted = false;
      cleanupPerm?.();
      navigator?.mediaDevices?.removeEventListener?.(
        'devicechange',
        onDeviceChange
      );
    };
  }, [refreshDevices, setCameraStatus]);

  const requestCamera = useCallback(async (): Promise<{
    success: boolean;
    status: CameraStatus;
  }> => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setCameraStatus('unsupported');
      return { success: false, status: 'unsupported' };
    }

    try {
      let stream: MediaStream;
      try {
        const constraints: MediaTrackConstraints = selectedDeviceId
          ? {
              deviceId: { exact: selectedDeviceId },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            }
          : {
              facingMode: { ideal: 'user' },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            };
        stream = await navigator.mediaDevices.getUserMedia({
          video: constraints,
        });
      } catch (err: any) {
        if (
          err?.name === 'OverconstrainedError' ||
          err?.name === 'NotFoundError' ||
          err?.name === 'ConstraintNotSatisfiedError'
        ) {
          if (selectedDeviceId) {
            setSelectedDeviceId('');
            try {
              localStorage.removeItem('sticker_foundry_camera');
            } catch {}
            await refreshDevices();
          }
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: {
                facingMode: { ideal: 'user' },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
              },
            });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({ video: true });
          }
        } else {
          throw err;
        }
      }

      cameraGranted = true;
      try {
        sessionStorage.setItem('sticker_foundry_camera_granted', 'true');
      } catch {}

      try {
        const track = stream?.getVideoTracks?.()?.[0];
        const actualDeviceId = track?.getSettings?.()?.deviceId;
        if (
          actualDeviceId &&
          selectedDeviceId &&
          actualDeviceId !== selectedDeviceId
        ) {
          console.warn(
            `Camera device mismatch: requested ${selectedDeviceId}, actual ${actualDeviceId}`
          );
          setSelectedDeviceId(actualDeviceId);
          try {
            localStorage.setItem('sticker_foundry_camera', actualDeviceId);
          } catch {}
        }
      } catch (err) {
        console.warn('Could not read actual deviceId:', err);
      }

      stream.getTracks().forEach((t) => t.stop());
      await new Promise((r) => setTimeout(r, 150));
      await refreshDevices();
      setCameraStatus('ready');
      setIsOsBlocked(false);
      return { success: true, status: 'ready' };
    } catch (err) {
      const status = await handleCameraError(err);
      return { success: false, status };
    }
  }, [
    handleCameraError,
    refreshDevices,
    selectedDeviceId,
    setSelectedDeviceId,
    setCameraStatus,
  ]);

  return {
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
    rawErrorMessage,
  };
}
