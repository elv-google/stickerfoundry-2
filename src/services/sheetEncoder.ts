const PREWARM_TIMEOUT_MS = 20000;
const CHUNK_SIZE = 8192;

interface EncodeResult {
  dataUrl: string;
  bytes: number;
  format: 'png' | 'webp';
  reason?: string;
  pngBytes: number;
  ms: number;
}

interface ActiveEncodeJob {
  fingerprint: string;
  promise: Promise<EncodeResult>;
  result: EncodeResult | null;
  terminate: () => void;
}

let activePrewarmJob: ActiveEncodeJob | null = null;
let nextEncodeJobId = 1;

function stripDataUrlPrefix(dataUrl: string): string {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

export function estimateBase64DecodedBytes(dataUrl: string): number {
  const raw = stripDataUrlPrefix(dataUrl);
  const padding = raw.endsWith('==') ? 2 : raw.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((raw.length * 3) / 4) - padding);
}

function base64ToArrayBuffer(dataUrl: string): ArrayBuffer {
  const raw = stripDataUrlPrefix(dataUrl);
  const binary = atob(raw);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function arrayBufferToWebpDataUrl(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.length));
    let str = '';
    for (let j = 0; j < slice.length; j++) {
      str += String.fromCharCode(slice[j]);
    }
    chunks.push(str);
  }
  return `data:image/webp;base64,${btoa(chunks.join(''))}`;
}

export function logSheetEncoding(
  format: string,
  pngBytes: number,
  sentBytes: number,
  ms: number,
  reason?: string
): void {
  const savedPct =
    pngBytes > 0 ? Math.round(((pngBytes - sentBytes) / pngBytes) * 1000) / 10 : 0;
  const suffix = format === 'png' && reason ? `, ${reason}` : '';
  console.debug(
    `[sheet-encoding] sent ${format}: ${pngBytes} -> ${sentBytes} (${savedPct}% saved) in ${ms} ms${suffix}`
  );
}

export function supportsLosslessWebpBoothVersion(version?: unknown): boolean {
  if (typeof version !== 'string') return false;
  const match = version.trim().match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return false;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (!Number.isFinite(major) || !Number.isFinite(minor) || !Number.isFinite(patch)) {
    return false;
  }
  if (major !== 3) return major > 3;
  if (minor !== 2) return minor > 2;
  return patch >= 5;
}

function startWebpEncodeJob(
  fingerprint: string,
  pngDataUrl: string,
  timeoutMs: number
): ActiveEncodeJob {
  const startedAt = performance.now();
  const pngBytes = estimateBase64DecodedBytes(pngDataUrl);
  const id = nextEncodeJobId++;

  let worker: Worker | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let settled = false;
  let resolvePromise!: (res: EncodeResult) => void;

  const cleanup = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (worker !== null) {
      try {
        worker.terminate();
      } catch {}
      worker = null;
    }
  };

  const finish = (res: EncodeResult) => {
    if (settled) return;
    settled = true;
    cleanup();
    job.result = res;
    resolvePromise(res);
  };

  const promise = new Promise<EncodeResult>((resolve) => {
    resolvePromise = resolve;

    if (typeof Worker === 'undefined') {
      finish({
        dataUrl: pngDataUrl,
        bytes: pngBytes,
        format: 'png',
        reason: 'worker-unavailable',
        pngBytes,
        ms: 0,
      });
      return;
    }

    let pngBuffer: ArrayBuffer;
    try {
      pngBuffer = base64ToArrayBuffer(pngDataUrl);
    } catch (err: any) {
      finish({
        dataUrl: pngDataUrl,
        bytes: pngBytes,
        format: 'png',
        reason: err?.message ? String(err.message) : 'png-decode-error',
        pngBytes,
        ms: Math.round(performance.now() - startedAt),
      });
      return;
    }

    try {
      worker = new Worker(
        new URL('../workers/webpEncodeWorker.ts', import.meta.url),
        { type: 'module' }
      );
    } catch (err: any) {
      finish({
        dataUrl: pngDataUrl,
        bytes: pngBytes,
        format: 'png',
        reason: err?.message ? String(err.message) : 'worker-init-error',
        pngBytes,
        ms: Math.round(performance.now() - startedAt),
      });
      return;
    }

    timer = setTimeout(() => {
      finish({
        dataUrl: pngDataUrl,
        bytes: pngBytes,
        format: 'png',
        reason: 'timeout',
        pngBytes,
        ms: Math.round(performance.now() - startedAt),
      });
    }, Math.max(1, timeoutMs));

    worker.onmessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg || msg.id !== id) return;

      if (msg.ok === true) {
        try {
          const webpDataUrl = arrayBufferToWebpDataUrl(msg.webp);
          const ms = Math.round(performance.now() - startedAt);
          finish({
            dataUrl: webpDataUrl,
            bytes: msg.webpBytes,
            format: 'webp',
            pngBytes: msg.pngBytes,
            ms,
          });
        } catch (err: any) {
          finish({
            dataUrl: pngDataUrl,
            bytes: pngBytes,
            format: 'png',
            reason: err?.message ? String(err.message) : 'base64-encode-error',
            pngBytes,
            ms: Math.round(performance.now() - startedAt),
          });
        }
      } else {
        finish({
          dataUrl: pngDataUrl,
          bytes: pngBytes,
          format: 'png',
          reason: msg.reason || 'encode-rejected',
          pngBytes: msg.pngBytes ?? pngBytes,
          ms: msg.ms ?? Math.round(performance.now() - startedAt),
        });
      }
    };

    worker.onerror = (err) => {
      finish({
        dataUrl: pngDataUrl,
        bytes: pngBytes,
        format: 'png',
        reason: err?.message ? String(err.message) : 'worker-error',
        pngBytes,
        ms: Math.round(performance.now() - startedAt),
      });
    };

    worker.postMessage({ id, png: pngBuffer }, [pngBuffer]);
  });

  const job: ActiveEncodeJob = {
    fingerprint,
    promise,
    result: null,
    terminate: () => {
      if (settled) {
        cleanup();
      } else {
        settled = true;
        cleanup();
        const res: EncodeResult = {
          dataUrl: pngDataUrl,
          bytes: pngBytes,
          format: 'png',
          reason: 'terminated',
          pngBytes,
          ms: Math.round(performance.now() - startedAt),
        };
        job.result = res;
        resolvePromise(res);
      }
    },
  };

  return job;
}

export function prewarmSheetWebp(fingerprint: string, pngDataUrl: string): void {
  if (!fingerprint || !pngDataUrl) return;
  if (activePrewarmJob) {
    if (activePrewarmJob.fingerprint === fingerprint) {
      if (
        activePrewarmJob.result === null ||
        activePrewarmJob.result.reason !== 'terminated'
      ) {
        return;
      }
    } else {
      activePrewarmJob.terminate();
      activePrewarmJob = null;
    }
  }
  activePrewarmJob = startWebpEncodeJob(
    fingerprint,
    pngDataUrl,
    PREWARM_TIMEOUT_MS
  );
}

export async function encodeSheetForBooth(
  fingerprint: string,
  pngDataUrl: string,
  timeoutMs: number
): Promise<{
  dataUrl: string;
  bytes: number;
  format: 'png' | 'webp';
  reason?: string;
}> {
  const pngBytes = estimateBase64DecodedBytes(pngDataUrl);
  const startedAt = performance.now();

  try {
    if (
      fingerprint &&
      activePrewarmJob &&
      activePrewarmJob.fingerprint === fingerprint &&
      activePrewarmJob.result?.reason !== 'terminated'
    ) {
      if (activePrewarmJob.result !== null) {
        const res = activePrewarmJob.result;
        logSheetEncoding(res.format, res.pngBytes, res.bytes, res.ms, res.reason);
        return {
          dataUrl: res.dataUrl,
          bytes: res.bytes,
          format: res.format,
          ...(res.reason ? { reason: res.reason } : {}),
        };
      }

      const job = activePrewarmJob;
      let raceTimer: ReturnType<typeof setTimeout> | null = null;
      const timeoutPromise = new Promise<EncodeResult>((resolve) => {
        raceTimer = setTimeout(() => {
          resolve({
            dataUrl: pngDataUrl,
            bytes: pngBytes,
            format: 'png',
            reason: 'timeout',
            pngBytes,
            ms: Math.round(performance.now() - startedAt),
          });
        }, Math.max(1, timeoutMs));
      });

      const winner = await Promise.race([job.promise, timeoutPromise]);
      if (raceTimer !== null) clearTimeout(raceTimer);

      if (winner.reason === 'timeout' && job.result === null) {
        job.terminate();
        if (activePrewarmJob === job) {
          activePrewarmJob = null;
        }
      }

      logSheetEncoding(
        winner.format,
        winner.pngBytes,
        winner.bytes,
        winner.ms,
        winner.reason
      );
      return {
        dataUrl: winner.dataUrl,
        bytes: winner.bytes,
        format: winner.format,
        ...(winner.reason ? { reason: winner.reason } : {}),
      };
    }

    if (activePrewarmJob) {
      activePrewarmJob.terminate();
      activePrewarmJob = null;
    }

    const job = startWebpEncodeJob(
      fingerprint || '__direct__',
      pngDataUrl,
      timeoutMs
    );
    if (fingerprint) {
      activePrewarmJob = job;
    }

    const res = await job.promise;
    logSheetEncoding(res.format, res.pngBytes, res.bytes, res.ms, res.reason);
    return {
      dataUrl: res.dataUrl,
      bytes: res.bytes,
      format: res.format,
      ...(res.reason ? { reason: res.reason } : {}),
    };
  } catch (err: any) {
    const ms = Math.round(performance.now() - startedAt);
    const reason = err?.message ? String(err.message) : 'encode-error';
    logSheetEncoding('png', pngBytes, pngBytes, ms, reason);
    return {
      dataUrl: pngDataUrl,
      bytes: pngBytes,
      format: 'png',
      reason,
    };
  }
}

export async function computeSheetFingerprint(dataUrl: string): Promise<string> {
  const commaIdx = dataUrl.indexOf(',');
  const payload = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;

  if (
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof TextEncoder !== 'undefined'
  ) {
    try {
      const encoded = new TextEncoder().encode(payload);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch (err) {
      console.warn(
        'crypto.subtle SHA-256 failed, using fallback fingerprint:',
        err
      );
    }
  }

  return `${payload.length}:${payload.slice(0, 64)}:${payload.slice(-64)}`;
}
