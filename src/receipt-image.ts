export async function fingerprint(image: Blob) {
  const hash = await crypto.subtle.digest('SHA-256', await image.arrayBuffer());
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2,'0')).join('');
}

export async function prepareReceiptImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {throw new Error('无法打开这张图片。');});
  try {
    const {width, height} = bitmap;
    if (width * height > 20_000_000) throw new Error('图片尺寸过大，请裁剪后重试。');
    // Keep enough pixels across the short edge for small prices in scrolling screenshots.
    const short = Math.min(width,height), long = Math.max(width,height);
    const scale = Math.min(1, Math.max(800 / short, Math.min(960 / short, 1920 / long)));
    if (scale === 1 && file.size <= 600_000) return file;


    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const encoded = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', .91));
    return encoded && (encoded.size < file.size || (scale < .9 && encoded.size < 600_000)) ? encoded : file;
  } finally {
    bitmap.close();
  }
}

export function dataUrl(blob: Blob) {
  return new Promise<string>((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('无法读取图片。'));
    reader.readAsDataURL(blob);
  });
}

export async function receiptCropper(source: Blob) {
  const bitmap = await createImageBitmap(source);
  return {
    close: () => bitmap.close(),
    findOrderThumbnails: (count: number) => findOrderThumbnails(bitmap, count) || (count > 1 ? findOrderThumbnails(bitmap, count, true) : undefined) || [],
    crop(region: unknown) {
      if (!Array.isArray(region) || region.length !== 4 ||
          !region.every(value => Number.isFinite(value) && value >= 0 && value <= 1000)) return;
      const [left, top, right, bottom] = region;
      const width = (right - left) * bitmap.width / 1000;
      const height = (bottom - top) * bitmap.height / 1000;
      if (width < 5 || height < 5 || width / height > 3 || height / width > 3 ||
          right - left > 400 || bottom - top > 400) return;
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 96 / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d');
      if (!context) return;
      context.drawImage(bitmap, left * bitmap.width / 1000, top * bitmap.height / 1000, width, height,
        0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', .86);
    },
  };
}

type Region = [number, number, number, number];

function findOrderThumbnails(bitmap: ImageBitmap, count: number, pale = false): Region[] | undefined {
  if (count < 1 || count > 12 || bitmap.height < bitmap.width * 1.3) return;
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = Math.round(bitmap.height * canvas.width / bitmap.width);
  if (canvas.height > 4000) return;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return;
  const { width, height } = canvas;
  context.drawImage(bitmap, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  const matches: { regions: Region[]; score: number }[] = [];
  const stripe = 11;
  const isPhotoPixel = (x: number, y: number) => {
    const offset = (y * width + x) * 4;
    const r = pixels[offset], g = pixels[offset + 1], b = pixels[offset + 2];
    const peak = Math.max(r, g, b);
    return pixels[offset + 3] > 180 && (peak - Math.min(r, g, b) > 31 || peak < (pale ? 225 : 195));
  };

  // Meituan order details put a vertical stack of similarly sized photos left of the product names.
  for (let x = 6; x <= 48; x += 3) {
    const bands: [number, number][] = [];
    let first = -1;
    let last = -1;
    for (let y = Math.round(height * .12); y < height * .88; y++) {
      let colored = 0;
      for (let px = x; px < x + stripe; px++) {
        if (isPhotoPixel(px, y)) colored++;
      }
      if (colored >= 5) {
        if (first < 0) first = y;
        last = y;
      } else if (first >= 0 && y - last > (pale ? 7 : 4)) {
        if (last - first >= 15 && last - first <= 50) bands.push([first, last]);
        first = -1;
      }
    }
    if (bands.length !== count) continue;
    const sizes = bands.map(([top, bottom]) => bottom - top + 1);
    const sortedSizes = [...sizes].sort((a,b) => a-b);
    const size = sortedSizes[Math.floor(count / 2)];
    if (sizes.some(value => value < size * .66 || value > size * 1.45)) continue;
    if (bands.some(([top], index) => index > 0 && top - bands[index - 1][0] > size * (pale ? 2.65 : 2.25))) continue;
    const side = Math.min(48, (pale ? Math.max(...sizes) : size) + 4);
    const regions: Region[] = bands.map(([top, bottom]) => {
      const center = x + Math.floor(stripe / 2);
      const hasPhoto = (column: number) => {
        let visible = 0;
        for (let row = top; row <= bottom; row++) {
          if (isPhotoPixel(column, row)) visible++;
        }
        return visible >= (bottom - top + 1) * .27;
      };
      let firstColumn = center;
      let lastColumn = center;
      while (firstColumn > 3 && hasPhoto(firstColumn - 1)) firstColumn--;
      while (lastColumn < 54 && hasPhoto(lastColumn + 1)) lastColumn++;
      const left = Math.max(0, (firstColumn + lastColumn - side) / 2);
      const middle = pale ? top + (side - 4) / 2 : (top + bottom) / 2;
      return [left / width * 1000, (middle - side / 2) / height * 1000,
        (left + side) / width * 1000, (middle + side / 2) / height * 1000];
    });
    matches.push({ regions, score: sizes.reduce((sum, value) => sum + value, 0) });
  }
  if (matches.length < 2) return;
  const bestScore = Math.max(...matches.map(match => match.score));
  const strongest = matches.filter(match => match.score >= bestScore * .9);
  if (strongest.length < 2) return;
  const middle = strongest[Math.floor(strongest.length / 2)].regions;
  const agrees = strongest.every(match => match.regions.every((region, i) =>
    Math.abs(region[1] - middle[i][1]) < 12 && Math.abs(region[0] - middle[i][0]) < 100));
  if (!agrees) return;
  if (!pale) return middle;
  // Use the shared left edge of the product tiles, even when a pale tile's
  // visible content pulls the initial estimate toward the inside of the tile.
  const medianLeft = [...middle].sort((a, b) => a[0] - b[0])[Math.floor(count / 2)][0];
  const anchor = Math.round(medianLeft * width / 1000) + 2;
  let edge = anchor;
  let bestContrast = 0;
  for (let x = Math.max(2, anchor - 6); x <= Math.min(width - 2, anchor + 12); x++) {
    let contrast = 0;
    for (const [, top, , bottom] of middle) {
      const first = Math.ceil(top * height / 1000) + 4;
      const last = Math.floor(bottom * height / 1000) - 4;
      for (let y = first; y < last; y++) {
        const before = (y * width + x - 2) * 4;
        const after = before + 12;
        for (let channel = 0; channel < 3; channel++) {
          contrast += Math.max(0, pixels[before + channel] - pixels[after + channel]);
        }
      }
    }
    if (contrast > bestContrast) {
      bestContrast = contrast;
      edge = x;
    }
  }
  const left = edge / width * 1000;
  const trimX = 2 / width * 1000;
  const trimY = 2 / height * 1000;
  return middle.map(([x, top, right, bottom]) => [
    left, top + trimY, left + right - x - trimX * 2, bottom - trimY,
  ]);
}

function openAttachments() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('jiayouyu-receipt-attachments', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('images')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function receiptAttachment(mode: 'readonly'|'readwrite', id:string, image?:Blob):Promise<Blob|undefined> {
  const db = await openAttachments()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('images', mode)
      const store = transaction.objectStore('images')
      const request = mode === 'readonly' ? store.get(id) : image ? store.put(image, id) : store.delete(id)
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}
