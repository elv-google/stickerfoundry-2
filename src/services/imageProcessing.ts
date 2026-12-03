import { LayoutType } from '../types';

interface WorkerSlot {
  worker: Worker;
  activeCount: number;
}

interface PendingTask {
  resolve: (value: any) => void;
  reject: (reason?: any) => void;
  workerInstance: WorkerSlot;
}

const POOL_SIZE =
  typeof navigator !== 'undefined'
    ? Math.min(4, navigator.hardwareConcurrency || 4)
    : 4;

const workerPool: WorkerSlot[] = [];
let nextTaskId = 0;
const pendingTasks = new Map<number, PendingTask>();

if (typeof window !== 'undefined') {
  for (let i = 0; i < POOL_SIZE; i++) {
    const worker = new Worker(
      new URL('../workers/imageWorker.ts', import.meta.url),
      { type: 'module' }
    );
    const slot: WorkerSlot = { worker, activeCount: 0 };

    worker.onmessage = (event: MessageEvent) => {
      const { id, result, error } = event.data;
      const task = pendingTasks.get(id);
      if (task) {
        pendingTasks.delete(id);
        task.workerInstance.activeCount = Math.max(
          0,
          task.workerInstance.activeCount - 1
        );
        if (error) {
          task.reject(new Error(error));
        } else {
          task.resolve(result);
        }
      }
    };

    worker.onerror = (err) => {
      console.error(`Web Worker ${i} global error:`, err);
      for (const [taskId, task] of pendingTasks.entries()) {
        if (task.workerInstance === slot) {
          pendingTasks.delete(taskId);
          task.reject(
            new Error(
              `Worker ${i} encountered an error: ${err.message || 'Worker failure'}`
            )
          );
        }
      }
      slot.activeCount = 0;
    };

    workerPool.push(slot);
  }
}

function runInWorker<T = Blob>(type: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    if (workerPool.length === 0) {
      reject(new Error('Worker pool is not initialized.'));
      return;
    }

    const id = nextTaskId++;
    let chosen = workerPool[0];
    for (let i = 1; i < workerPool.length; i++) {
      if (workerPool[i].activeCount < chosen.activeCount) {
        chosen = workerPool[i];
      }
    }

    chosen.activeCount++;
    pendingTasks.set(id, { resolve, reject, workerInstance: chosen });
    chosen.worker.postMessage({ id, type, payload });
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function optimizeCaptureImage(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      const maxDim = 768;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function processGreenScreen(base64: string): Promise<string> {
  const blob = await runInWorker<Blob>('processGreenScreen', { base64 });
  return blobToDataUrl(blob);
}

export async function addStrokeToImage(
  base64: string,
  strokeRadius: number,
  insetRadius = 0
): Promise<string> {
  const blob = await runInWorker<Blob>('addStroke', {
    base64,
    strokeRadius,
    insetRadius,
  });
  return blobToDataUrl(blob);
}

export async function assemblePrintSheetClient(
  stickerUrls: string[],
  layoutType: LayoutType = 'grid2x3',
  customTemplateUrl?: string | null,
  eventName?: string,
  sheetNumber?: number
): Promise<string> {
  const blob = await runInWorker<Blob>('assemblePrintSheet', {
    stickerUrls,
    layoutType,
    customTemplateUrl,
    eventName,
    sheetNumber,
  });
  return blobToDataUrl(blob);
}

export async function validatePrintSheetForBooth(
  sheetDataUrl: string,
  minEdgeMargin = 40
): Promise<{ valid: boolean; reason?: string }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (img.width !== 1216 || img.height !== 2128) {
        resolve({
          valid: false,
          reason: `Sheet size must be exactly 1216 x 2128 (got ${img.width} x ${img.height}).`,
        });
        return;
      }

      const canvas = document.createElement('canvas');
      canvas.width = 1216;
      canvas.height = 2128;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        resolve({ valid: true });
        return;
      }

      ctx.drawImage(img, 0, 0);
      const hasOpaqueInRect = (
        rx: number,
        ry: number,
        rw: number,
        rh: number
      ): boolean => {
        const data = ctx.getImageData(rx, ry, rw, rh).data;
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] > 10) return true;
        }
        return false;
      };

      if (hasOpaqueInRect(0, 0, 1216, minEdgeMargin)) {
        resolve({
          valid: false,
          reason:
            'Artwork touches within 40px of the top edge. Please re-assemble with spacing.',
        });
        return;
      }
      if (hasOpaqueInRect(0, 2128 - minEdgeMargin, 1216, minEdgeMargin)) {
        resolve({
          valid: false,
          reason:
            'Artwork touches within 40px of the bottom edge. Please re-assemble with spacing.',
        });
        return;
      }
      if (
        hasOpaqueInRect(
          0,
          minEdgeMargin,
          minEdgeMargin,
          2128 - 2 * minEdgeMargin
        )
      ) {
        resolve({
          valid: false,
          reason:
            'Artwork touches within 40px of the left edge. Please re-assemble with spacing.',
        });
        return;
      }
      if (
        hasOpaqueInRect(
          1216 - minEdgeMargin,
          minEdgeMargin,
          minEdgeMargin,
          2128 - 2 * minEdgeMargin
        )
      ) {
        resolve({
          valid: false,
          reason:
            'Artwork touches within 40px of the right edge. Please re-assemble with spacing.',
        });
        return;
      }

      resolve({ valid: true });
    };
    img.onerror = () => {
      resolve({
        valid: false,
        reason: 'Could not load print sheet image for alpha check.',
      });
    };
    img.src = sheetDataUrl;
  });
}

export function compressImage(
  src: string,
  maxDim = 1500,
  quality = 0.95
): Promise<{ base64: string; originalSize: number; compressedSize: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      let w = img.width;
      let h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject('No ctx');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);
      const base64 = canvas.toDataURL('image/webp', quality);
      const commaIdx = base64.indexOf(',') + 1;
      const compressedSize = Math.ceil((base64.length - commaIdx) * 0.75);
      resolve({
        base64,
        originalSize: src.length,
        compressedSize,
      });
    };
    img.onerror = reject;
    img.src = src;
  });
}

export type UploadedSheetCheckResult =
  | { ok: false; message: string }
  | {
      ok: true;
      dataUrl: string;
      width: number;
      height: number;
      exactSize: boolean;
    };

export async function checkUploadedSheet(
  file: File
): Promise<UploadedSheetCheckResult> {
  if (file.type && file.type !== 'image/png') {
    return {
      ok: false,
      message:
        "This isn't a PNG file. Save your sheet as a PNG with a transparent background.",
    };
  }
  if (file.size > 7340032) {
    return {
      ok: false,
      message: 'This file is too big (max 7 MB). Save it at 1216 x 2128 px.',
    };
  }

  const isIos =
    typeof navigator !== 'undefined' &&
    (/iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

  const notPngMsg = isIos
    ? "This isn't a PNG file. Save your sheet as a PNG with a transparent background. If you picked it from Photos, save it to Files and pick it from there."
    : "This isn't a PNG file. Save your sheet as a PNG with a transparent background.";

  try {
    const headerBuf = await file.slice(0, 8).arrayBuffer();
    const bytes = new Uint8Array(headerBuf);
    const pngMagic = [137, 80, 78, 71, 13, 10, 26, 10];
    if (bytes.length !== 8) {
      return { ok: false, message: notPngMsg };
    }
    for (let i = 0; i < 8; i++) {
      if (bytes[i] !== pngMagic[i]) {
        return { ok: false, message: notPngMsg };
      }
    }
  } catch {
    return { ok: false, message: notPngMsg };
  }

  const objectUrl = URL.createObjectURL(file);
  let width = 0;
  let height = 0;
  let drawable: CanvasImageSource | null = null;
  let bitmapToClose: ImageBitmap | null = null;

  try {
    if (typeof createImageBitmap !== 'undefined') {
      const bmp = await createImageBitmap(file);
      width = bmp.width;
      height = bmp.height;
      drawable = bmp;
      bitmapToClose = bmp;
    } else {
      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          width = img.naturalWidth || img.width;
          height = img.naturalHeight || img.height;
          drawable = img;
          resolve();
        };
        img.onerror = () => reject(new Error('Decode failure'));
        img.src = objectUrl;
      });
    }
  } catch {
    URL.revokeObjectURL(objectUrl);
    return { ok: false, message: "We couldn't open this image." };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  const maxSide = Math.max(width, height);
  if (maxSide < 120) {
    bitmapToClose?.close();
    return {
      ok: false,
      message: 'This image is too small to print stickers from.',
    };
  }
  if (maxSide > 8192 || width * height > 16777216) {
    bitmapToClose?.close();
    return {
      ok: false,
      message: 'This image is too large. Save it at 1216 x 2128 px.',
    };
  }

  let sampleW = width;
  let sampleH = height;
  if (maxSide > 4096) {
    const ratio = 4096 / maxSide;
    sampleW = Math.max(1, Math.round(width * ratio));
    sampleH = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !drawable) {
    bitmapToClose?.close();
    return { ok: false, message: "We couldn't open this image." };
  }

  ctx.drawImage(drawable, 0, 0, sampleW, sampleH);
  bitmapToClose?.close();

  const pixels = ctx.getImageData(0, 0, sampleW, sampleH).data;
  let hasTransparent = false;
  let hasOpaque = false;
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] < 128) hasTransparent = true;
    else hasOpaque = true;
    if (hasTransparent && hasOpaque) break;
  }

  if (!hasTransparent) {
    return {
      ok: false,
      message:
        'This sheet has no transparent background, so it would be cut as one rectangle. Remove the background and save as PNG.',
    };
  }
  if (!hasOpaque) {
    return {
      ok: false,
      message: 'This sheet is empty (fully transparent).',
    };
  }

  const exactSize = width === 1216 && height === 2128;
  if (exactSize) {
    let touchesEdge = false;
    for (let y = 0; y < height; y++) {
      const yBorder = y < 15 || y >= height - 15;
      for (let x = 0; x < width; x++) {
        if (yBorder || x < 15 || x >= width - 15) {
          const alphaIdx = (y * width + x) * 4 + 3;
          if (pixels[alphaIdx] >= 128) {
            touchesEdge = true;
            break;
          }
        }
      }
      if (touchesEdge) break;
    }

    if (touchesEdge) {
      return {
        ok: false,
        message:
          'A sticker is too close to the edge of the sheet. Keep every sticker at least 3 mm (about 40 px) from the edges.',
      };
    }
  }

  let dataUrl = '';
  try {
    const rawUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
    const commaIdx = rawUrl.indexOf(',');
    dataUrl =
      'data:image/png;base64,' +
      (commaIdx >= 0 ? rawUrl.slice(commaIdx + 1) : rawUrl);
  } catch {
    return { ok: false, message: "We couldn't open this image." };
  }

  return {
    ok: true,
    dataUrl,
    width,
    height,
    exactSize,
  };
}
