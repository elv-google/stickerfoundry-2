import { onAuthStateChanged } from 'firebase/auth';
import { auth, dbPatch } from './firebase';

function getKolkataDayHour(): { day: string; hour: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  const month = parts.find((p) => p.type === 'month')?.value || '01';
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  const rawHour = parts.find((p) => p.type === 'hour')?.value || '00';

  return {
    day: `${year}-${month}-${day}`,
    hour: (rawHour === '24' ? '00' : rawHour).padStart(2, '0'),
  };
}

function getSanitizedHost(): string {
  return (
    (typeof window !== 'undefined' &&
      window.location.hostname
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '_')
        .slice(0, 80)) ||
    'unknown_host'
  );
}

function getSanitizedBooth(boothId?: string | null): string {
  return boothId && /^[a-z0-9_-]{2,35}$/.test(boothId) ? boothId : 'no_booth';
}

function getDeviceBucket(): 'mobile' | 'desktop' {
  return typeof window !== 'undefined' && window.innerWidth < 640
    ? 'mobile'
    : 'desktop';
}

const pendingMetrics: Array<{ metric: string; boothId?: string | null }> = [];
let listenerInitialized = false;

function ensureAnalyticsListener(): void {
  if (listenerInitialized || typeof window === 'undefined' || !auth) return;
  listenerInitialized = true;
  try {
    onAuthStateChanged(auth, (user) => {
      if (user && pendingMetrics.length > 0) {
        const queued = pendingMetrics.splice(0, pendingMetrics.length);
        for (const item of queued) {
          trackMetric(item.metric, item.boothId);
        }
      }
    });
  } catch {}
}

if (typeof window !== 'undefined') {
  ensureAnalyticsListener();
}

export function trackMetric(metric: string, boothId?: string | null): void {
  try {
    if (
      typeof window === 'undefined' ||
      !auth ||
      !/^[a-z0-9_]{1,40}$/.test(metric)
    ) {
      return;
    }
    ensureAnalyticsListener();

    if (!auth.currentUser) {
      if (pendingMetrics.length < 50) {
        pendingMetrics.push({ metric, boothId });
      }
      return;
    }

    const { day, hour } = getKolkataDayHour();
    const host = getSanitizedHost();
    const booth = getSanitizedBooth(boothId);
    const device = getDeviceBucket();
    const inc = { '.sv': { increment: 1 } };

    const updates: Record<string, unknown> = {
      [`analytics/totals/${metric}`]: inc,
      [`analytics/byDay/${day}/${metric}`]: inc,
      [`analytics/byHour/${day}-${hour}/${metric}`]: inc,
      [`analytics/byBooth/${booth}/${metric}`]: inc,
      [`analytics/byBoothDay/${booth}/${day}/${metric}`]: inc,
      [`analytics/byApp/${host}/${metric}`]: inc,
      [`analytics/slices/${day}/${hour}/${host}/${booth}/${device}/${metric}`]: inc,
    };

    dbPatch(updates).catch(() => {});
  } catch {}
}
