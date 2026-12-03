export function getInterleavedStickers(
  stickers: string[],
  quantities: number[],
  targetSlots = 8
): string[] {
  const result: string[] = [];
  const counts = [...quantities];
  let added = true;

  while (added) {
    added = false;
    for (let i = 0; i < stickers.length; i++) {
      if (counts[i] > 0 && stickers[i]) {
        result.push(stickers[i]);
        counts[i]--;
        added = true;
      }
    }
  }

  const nonEmpty = result.filter(Boolean);
  if (nonEmpty.length === 0) return [];

  while (result.length < targetSlots) {
    result.push(nonEmpty[result.length % nonEmpty.length]);
  }

  return result.slice(0, targetSlots);
}

export function downloadImage(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function scrollFieldIntoView(element: HTMLElement): void {
  const vv = window.visualViewport;
  const isCoarsePointer =
    window.matchMedia?.('(pointer: coarse)').matches ?? false;
  if (!isCoarsePointer) return;

  const ensureVisible = () => {
    const rect = element.getBoundingClientRect();
    const visibleBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    if (rect.bottom > visibleBottom - 8 || rect.top < 0) {
      element.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  };

  window.setTimeout(ensureVisible, 300);

  if (vv) {
    const onResize = () => ensureVisible();
    vv.addEventListener('resize', onResize);
    const onBlur = () => {
      vv.removeEventListener('resize', onResize);
      element.removeEventListener('blur', onBlur);
    };
    element.addEventListener('blur', onBlur);
  }
}
