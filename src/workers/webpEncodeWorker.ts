/// <reference lib="webworker" />
import { decode as decodePng } from '@jsquash/png';
import { decode as decodeWebp, encode as encodeWebp } from '@jsquash/webp';

if (typeof globalThis.ImageData === 'undefined') {
  (globalThis as any).ImageData = class {
    data: Uint8ClampedArray;
    width: number;
    height: number;
    colorSpace = 'srgb';
    constructor(
      dataOrWidth: Uint8ClampedArray | number,
      widthOrHeight: number,
      height?: number
    ) {
      if (typeof dataOrWidth === 'number') {
        this.width = dataOrWidth;
        this.height = widthOrHeight;
        this.data = new Uint8ClampedArray(this.width * this.height * 4);
      } else {
        this.data = dataOrWidth;
        this.width = widthOrHeight;
        this.height = height ?? dataOrWidth.length / (4 * widthOrHeight);
      }
    }
  };
}

const workerSelf = self as unknown as DedicatedWorkerGlobalScope;

workerSelf.onmessage = async (event: MessageEvent) => {
  const { id, png } = event.data || {};
  const start = performance.now();

  try {
    if (!(png instanceof ArrayBuffer) || png.byteLength < 25) {
      const ms = Math.round(performance.now() - start);
      workerSelf.postMessage({
        id,
        ok: false,
        reason: 'invalid-png',
        pngBytes: png?.byteLength ?? 0,
        ms,
      });
      return;
    }

    const pngBytes = png.byteLength;
    if (new Uint8Array(png)[24] === 16) {
      const ms = Math.round(performance.now() - start);
      workerSelf.postMessage({
        id,
        ok: false,
        reason: 'png-16bit',
        pngBytes,
        ms,
      });
      return;
    }

    const decodedPng = await decodePng(png);
    const webpBuffer = await encodeWebp(decodedPng, {
      lossless: 1,
      exact: 1,
      method: 1,
      quality: 100,
    });
    const decodedWebp = await decodeWebp(webpBuffer);

    const srcPixels = decodedPng.data;
    const dstPixels = decodedWebp.data;
    let identical =
      decodedPng.width === decodedWebp.width &&
      decodedPng.height === decodedWebp.height &&
      srcPixels.length === dstPixels.length;

    if (identical) {
      for (let i = 0; i < srcPixels.length; i++) {
        if (srcPixels[i] !== dstPixels[i]) {
          identical = false;
          break;
        }
      }
    }

    const webpBytes = webpBuffer.byteLength;
    const ms = Math.round(performance.now() - start);

    if (!identical) {
      workerSelf.postMessage({
        id,
        ok: false,
        reason: 'not-identical',
        pngBytes,
        webpBytes,
        ms,
      });
      return;
    }

    if (!(webpBytes < pngBytes)) {
      workerSelf.postMessage({
        id,
        ok: false,
        reason: 'not-smaller',
        pngBytes,
        webpBytes,
        ms,
      });
      return;
    }

    workerSelf.postMessage(
      {
        id,
        ok: true,
        webp: webpBuffer,
        pngBytes,
        webpBytes,
        ms,
      },
      [webpBuffer]
    );
  } catch (err: any) {
    const ms = Math.round(performance.now() - start);
    const reason = err?.message ? String(err.message) : String(err || 'worker-error');
    workerSelf.postMessage({
      id,
      ok: false,
      reason,
      pngBytes: png instanceof ArrayBuffer ? png.byteLength : 0,
      ms,
    });
  }
};
