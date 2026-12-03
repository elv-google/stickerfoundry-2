/// <reference lib="webworker" />

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  const s = max === 0 ? 0 : delta / max;
  const v = max;

  if (max !== min) {
    switch (max) {
      case r:
        h = (g - b) / delta + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / delta + 2;
        break;
      case b:
        h = (r - g) / delta + 4;
        break;
    }
    h /= 6;
  }
  return [h * 360, s, v];
}

function cornerStdDev(data: Uint8ClampedArray, width: number, height: number): number {
  const corners = [
    { xStart: 0, yStart: 0 },
    { xStart: width - 8, yStart: 0 },
    { xStart: 0, yStart: height - 8 },
    { xStart: width - 8, yStart: height - 8 },
  ];

  let sum = 0;
  let sumSq = 0;
  let count = 0;

  for (const corner of corners) {
    const startX = Math.max(0, Math.min(width - 1, corner.xStart));
    const startY = Math.max(0, Math.min(height - 1, corner.yStart));
    for (let dy = 0; dy < 8; dy++) {
      for (let dx = 0; dx < 8; dx++) {
        const x = startX + dx;
        const y = startY + dy;
        if (x >= 0 && x < width && y >= 0 && y < height) {
          const idx = (y * width + x) * 4;
          const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          sum += lum;
          sumSq += lum * lum;
          count++;
        }
      }
    }
  }

  if (count === 0) return 0;
  const mean = sum / count;
  const variance = sumSq / count - mean * mean;
  return Math.sqrt(Math.max(0, variance));
}

function dilateMask(
  mask: Uint8Array,
  width: number,
  height: number,
  radius = 2
): Uint8Array {
  const out = new Uint8Array(mask.length);
  out.set(mask);
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      if (mask[rowOffset + x] === 1) {
        for (let dy = -radius; dy <= radius; dy++) {
          const ny = y + dy;
          if (ny >= 0 && ny < height) {
            const nRow = ny * width;
            for (let dx = -radius; dx <= radius; dx++) {
              const nx = x + dx;
              if (nx >= 0 && nx < width) {
                out[nRow + nx] = 1;
              }
            }
          }
        }
      }
    }
  }
  return out;
}

function smoothBoundary(mask: Uint8Array, width: number, height: number): Float32Array {
  const out = new Float32Array(mask.length);
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x;
      const val = mask[idx];
      let isEdge = false;
      if (
        (x > 0 && mask[idx - 1] !== val) ||
        (x < width - 1 && mask[idx + 1] !== val) ||
        (y > 0 && mask[idx - width] !== val) ||
        (y < height - 1 && mask[idx + width] !== val)
      ) {
        isEdge = true;
      }

      if (!isEdge) {
        out[idx] = val;
        continue;
      }

      let sum = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny >= 0 && ny < height) {
          const nRow = ny * width;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx >= 0 && nx < width) {
              sum += mask[nRow + nx];
              count++;
            }
          }
        }
      }
      out[idx] = sum / count;
    }
  }
  return out;
}

async function loadBlob(url: string): Promise<Blob> {
  if (!url) throw new Error('Image could not be loaded');
  if (url.startsWith('data:') || url.startsWith('blob:')) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Image could not be loaded');
    return res.blob();
  }
  if (url.startsWith('https:')) {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error('Image could not be loaded');
    return res.blob();
  }
  throw new Error('Image could not be loaded');
}

self.onmessage = async (event: MessageEvent) => {
  const { id, type, payload } = event.data;

  try {
    if (type === 'processGreenScreen') {
      const { base64 } = payload;
      const blob = await loadBlob(base64);
      const bitmap = await createImageBitmap(blob);
      const width = bitmap.width;
      const height = bitmap.height;

      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();

      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data;

      const stdDev = cornerStdDev(data, width, height);
      const toleranceSq = 2250 * Math.min(2.5, Math.max(0.8, 1 + (stdDev - 6) * 0.06));
      console.log(
        `[Chroma Key] Corner pixels standard deviation is ${stdDev.toFixed(2)}. Selected flood fill tolerance squared: ${toleranceSq.toFixed(0)}.`
      );

      let bgMask: Uint8Array<ArrayBufferLike> = new Uint8Array(width * height);
      for (let i = 0; i < data.length; i += 4) {
        const [h, s, v] = rgbToHsv(data[i], data[i + 1], data[i + 2]);
        if (h >= 95 && h <= 145 && s > 0.75 && v > 0.7) {
          bgMask[i / 4] = 1;
        }
      }

      const cornerIndices = [
        0,
        width - 1,
        (height - 1) * width,
        width * height - 1,
      ];
      let clearedCorners = 0;
      for (const idx of cornerIndices) {
        if (bgMask[idx] === 1) clearedCorners++;
      }

      if (clearedCorners < 3) {
        console.log(
          `[Chroma Key] Only ${clearedCorners}/4 corners cleared. Activating continuous flood-fill with dynamic tolerance...`
        );
        const visited = new Uint8Array(width * height);
        const queue: number[] = [];
        const seeds = [
          { x: 0, y: 0 },
          { x: width - 1, y: 0 },
          { x: 0, y: height - 1 },
          { x: width - 1, y: height - 1 },
        ];
        const neighbors = [
          { dx: 1, dy: 0 },
          { dx: -1, dy: 0 },
          { dx: 0, dy: 1 },
          { dx: 0, dy: -1 },
        ];

        for (const seed of seeds) {
          const seedIdx = seed.y * width + seed.x;
          if (visited[seedIdx] === 0) {
            const sr = data[seedIdx * 4];
            const sg = data[seedIdx * 4 + 1];
            const sb = data[seedIdx * 4 + 2];
            queue.push(seed.x, seed.y);
            visited[seedIdx] = 1;
            bgMask[seedIdx] = 1;

            let head = 0;
            while (head < queue.length) {
              const cx = queue[head++];
              const cy = queue[head++];
              for (const n of neighbors) {
                const nx = cx + n.dx;
                const ny = cy + n.dy;
                if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                  const nIdx = ny * width + nx;
                  if (visited[nIdx] === 0) {
                    const dr = data[nIdx * 4] - sr;
                    const dg = data[nIdx * 4 + 1] - sg;
                    const db = data[nIdx * 4 + 2] - sb;
                    if (dr * dr + dg * dg + db * db < toleranceSq) {
                      visited[nIdx] = 1;
                      bgMask[nIdx] = 1;
                      queue.push(nx, ny);
                    }
                  }
                }
              }
            }
          }
        }
      }

      bgMask = dilateMask(bgMask, width, height, 2);
      const softBg = smoothBoundary(bgMask, width, height);

      for (let i = 0; i < data.length; i += 4) {
        const pIdx = i / 4;
        const bgVal = softBg[pIdx];
        if (bgVal >= 1) {
          data[i + 3] = 0;
        } else if (bgVal <= 0) {
          let a = data[i + 3];
          if (a > 0 && a < 64) a = 0;
          else if (a >= 128) a = 255;
          data[i + 3] = a;
        } else {
          const fgFactor = 1 - bgVal;
          let a = data[i + 3] * fgFactor;
          if (a < 10) a = 0;
          data[i + 3] = a;
        }
      }

      ctx.putImageData(imageData, 0, 0);
      const outBlob = await canvas.convertToBlob({ type: 'image/png' });
      self.postMessage({ id, result: outBlob });
    } else if (type === 'addStroke') {
      const { base64, strokeRadius, insetRadius = 0 } = payload;
      const blob = await loadBlob(base64);
      const bitmap = await createImageBitmap(blob);
      const pad = Math.max(Math.ceil(strokeRadius), Math.ceil(insetRadius));
      const srcW = bitmap.width;
      const srcH = bitmap.height;
      const width = srcW + pad * 2;
      const height = srcH + pad * 2;

      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(bitmap, pad, pad);
      bitmap.close();

      const data = ctx.getImageData(0, 0, width, height).data;
      const alphaThreshold = 128;

      if (insetRadius > 0) {
        const nearX = new Int16Array(width * height).fill(-1);
        const nearY = new Int16Array(width * height).fill(-1);

        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] < alphaThreshold) {
              const idx = y * width + x;
              nearX[idx] = x;
              nearY[idx] = y;
            }
          }
        }

        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const idx = y * width + x;
            let bx = nearX[idx];
            let by = nearY[idx];
            let bestDist = bx === -1 ? 1e9 : (x - bx) ** 2 + (y - by) ** 2;
            const check = (nx: number, ny: number) => {
              if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                const nIdx = ny * width + nx;
                const cx = nearX[nIdx];
                if (cx !== -1) {
                  const cy = nearY[nIdx];
                  const d = (x - cx) ** 2 + (y - cy) ** 2;
                  if (d < bestDist) {
                    bestDist = d;
                    bx = cx;
                    by = cy;
                  }
                }
              }
            };
            check(x - 1, y);
            check(x, y - 1);
            check(x - 1, y - 1);
            check(x + 1, y - 1);
            nearX[idx] = bx;
            nearY[idx] = by;
          }
        }

        for (let y = height - 1; y >= 0; y--) {
          for (let x = width - 1; x >= 0; x--) {
            const idx = y * width + x;
            let bx = nearX[idx];
            let by = nearY[idx];
            let bestDist = bx === -1 ? 1e9 : (x - bx) ** 2 + (y - by) ** 2;
            const check = (nx: number, ny: number) => {
              if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                const nIdx = ny * width + nx;
                const cx = nearX[nIdx];
                if (cx !== -1) {
                  const cy = nearY[nIdx];
                  const d = (x - cx) ** 2 + (y - cy) ** 2;
                  if (d < bestDist) {
                    bestDist = d;
                    bx = cx;
                    by = cy;
                  }
                }
              }
            };
            check(x + 1, y);
            check(x, y + 1);
            check(x + 1, y + 1);
            check(x - 1, y + 1);
            nearX[idx] = bx;
            nearY[idx] = by;
          }
        }

        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const idx = y * width + x;
            const bx = nearX[idx];
            if (bx !== -1) {
              const by = nearY[idx];
              if (Math.sqrt((x - bx) ** 2 + (y - by) ** 2) <= insetRadius) {
                data[idx * 4] = 0;
                data[idx * 4 + 1] = 0;
                data[idx * 4 + 2] = 0;
                data[idx * 4 + 3] = 0;
              }
            }
          }
        }
      }

      if (strokeRadius > 0) {
        const nearX = new Int16Array(width * height).fill(-1);
        const nearY = new Int16Array(width * height).fill(-1);

        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] >= alphaThreshold) {
              const idx = y * width + x;
              nearX[idx] = x;
              nearY[idx] = y;
            }
          }
        }

        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const idx = y * width + x;
            let bx = nearX[idx];
            let by = nearY[idx];
            let bestDist = bx === -1 ? 1e9 : (x - bx) ** 2 + (y - by) ** 2;
            const check = (nx: number, ny: number) => {
              if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                const nIdx = ny * width + nx;
                const cx = nearX[nIdx];
                if (cx !== -1) {
                  const cy = nearY[nIdx];
                  const d = (x - cx) ** 2 + (y - cy) ** 2;
                  if (d < bestDist) {
                    bestDist = d;
                    bx = cx;
                    by = cy;
                  }
                }
              }
            };
            check(x - 1, y);
            check(x, y - 1);
            check(x - 1, y - 1);
            check(x + 1, y - 1);
            nearX[idx] = bx;
            nearY[idx] = by;
          }
        }

        for (let y = height - 1; y >= 0; y--) {
          for (let x = width - 1; x >= 0; x--) {
            const idx = y * width + x;
            let bx = nearX[idx];
            let by = nearY[idx];
            let bestDist = bx === -1 ? 1e9 : (x - bx) ** 2 + (y - by) ** 2;
            const check = (nx: number, ny: number) => {
              if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                const nIdx = ny * width + nx;
                const cx = nearX[nIdx];
                if (cx !== -1) {
                  const cy = nearY[nIdx];
                  const d = (x - cx) ** 2 + (y - cy) ** 2;
                  if (d < bestDist) {
                    bestDist = d;
                    bx = cx;
                    by = cy;
                  }
                }
              }
            };
            check(x + 1, y);
            check(x, y + 1);
            check(x + 1, y + 1);
            check(x - 1, y + 1);
            nearX[idx] = bx;
            nearY[idx] = by;
          }
        }

        const outImage = new ImageData(width, height);
        const out = outImage.data;

        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const idx = y * width + x;
            const bx = nearX[idx];
            if (data[idx * 4 + 3] > 0) {
              out[idx * 4] = data[idx * 4];
              out[idx * 4 + 1] = data[idx * 4 + 1];
              out[idx * 4 + 2] = data[idx * 4 + 2];
              out[idx * 4 + 3] = data[idx * 4 + 3];
            } else if (bx !== -1) {
              const by = nearY[idx];
              const dist = Math.sqrt((x - bx) ** 2 + (y - by) ** 2);
              if (dist <= strokeRadius) {
                let alpha = 255;
                if (strokeRadius - dist < 1) {
                  alpha = Math.round(255 * (strokeRadius - dist));
                }
                out[idx * 4] = 255;
                out[idx * 4 + 1] = 255;
                out[idx * 4 + 2] = 255;
                out[idx * 4 + 3] = alpha;
              }
            }
          }
        }

        ctx.putImageData(outImage, 0, 0);
      }

      const outBlob = await canvas.convertToBlob({ type: 'image/png' });
      self.postMessage({ id, result: outBlob });
    } else if (type === 'assemblePrintSheet') {
      const { stickerUrls, layoutType } = payload;
      const sheetW = 1216;
      const sheetH = 2128;
      const canvas = new OffscreenCanvas(sheetW, sheetH);
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, sheetW, sheetH);

      const is2x3 = layoutType === 'grid2x3';
      const slots = is2x3 ? 6 : 8;
      let urls: string[] = [...stickerUrls];
      if (urls.length > 0 && urls.length < slots) {
        const needed = slots - urls.length;
        for (let i = 0; i < needed; i++) {
          const randIdx = Math.floor(Math.random() * stickerUrls.length);
          urls.push(stickerUrls[randIdx]);
        }
      }
      urls = urls.slice(0, slots);

      const bitmaps = await Promise.all(
        urls.map(async (u) => {
          const b = await loadBlob(u);
          return createImageBitmap(b);
        })
      );

      const getOpaqueBounds = (bmp: ImageBitmap) => {
        const w = bmp.width;
        const h = bmp.height;
        const tempCtx = new OffscreenCanvas(w, h).getContext('2d', {
          willReadFrequently: true,
        })!;
        tempCtx.drawImage(bmp, 0, 0);
        const pixels = tempCtx.getImageData(0, 0, w, h).data;
        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;
        let found = false;

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (pixels[(y * w + x) * 4 + 3] > 5) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
              found = true;
            }
          }
        }

        return found
          ? {
              sx: minX,
              sy: minY,
              sw: Math.max(1, maxX - minX + 1),
              sh: Math.max(1, maxY - minY + 1),
            }
          : { sx: 0, sy: 0, sw: w, sh: h };
      };

      const margin = 48;
      const colGap = 32;
      const cols = 2;
      const rows = is2x3 ? 3 : 4;
      const rowGap = is2x3 ? 40 : 32;

      const innerW = sheetW - 2 * margin;
      const innerH = sheetH - 2 * margin;
      const cellW = (innerW - (cols - 1) * colGap) / cols;
      const cellH = (innerH - (rows - 1) * rowGap) / rows;

      for (let i = 0; i < bitmaps.length; i++) {
        const bmp = bitmaps[i];
        const bounds = getOpaqueBounds(bmp);
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cellX = margin + col * (cellW + colGap);
        const cellY = margin + row * (cellH + rowGap);

        let scale = Math.min(cellW / bounds.sw, cellH / bounds.sh);
        let drawW = bounds.sw * scale;
        let drawH = bounds.sh * scale;

        if (Math.max(drawW, drawH) < 120) {
          const minScale = 120 / Math.max(bounds.sw, bounds.sh);
          scale = Math.min(minScale, Math.min(cellW / bounds.sw, cellH / bounds.sh));
          drawW = bounds.sw * scale;
          drawH = bounds.sh * scale;
        }

        const dx = cellX + (cellW - drawW) / 2;
        const dy = cellY + (cellH - drawH) / 2;
        ctx.drawImage(
          bmp,
          bounds.sx,
          bounds.sy,
          bounds.sw,
          bounds.sh,
          dx,
          dy,
          drawW,
          drawH
        );
        bmp.close();
      }

      for (const bmp of bitmaps) {
        try {
          bmp.close();
        } catch {}
      }

      const outBlob = await canvas.convertToBlob({ type: 'image/png' });
      self.postMessage({ id, result: outBlob });
    }
  } catch (err: any) {
    self.postMessage({ id, error: err?.message || String(err) });
  }
};
