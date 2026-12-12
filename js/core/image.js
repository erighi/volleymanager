/**
 * Shrink a picked image file to a small data URL (for a logo kept inside the match or tournament
 * info). The longest side becomes at most `max` pixels; PNG keeps transparency.
 */
export async function shrinkImage(file, max = 240) {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('That file is not an image the app can read'));
      img.src = url;
    });
    const scale = Math.min(1, max / Math.max(image.naturalWidth || max, image.naturalHeight || max));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((image.naturalWidth || max) * scale));
    canvas.height = Math.max(1, Math.round((image.naturalHeight || max) * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const png = canvas.toDataURL('image/png');
    return png.length <= 120_000 ? png : canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}
