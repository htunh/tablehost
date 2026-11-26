export interface CompressedImage {
  base64: string;
  mimeType: string;
  previewUrl: string;
}

/**
 * Compresses and resizes a captured or uploaded image to keep mobile uploads
 * fast over cafe Wi-Fi / cellular connections while keeping text crisp for OCR.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1280,
  quality = 0.82
): Promise<CompressedImage> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  return compressDataUrl(dataUrl, maxDimension, quality);
}

export async function compressDataUrl(
  dataUrl: string,
  maxDimension = 1280,
  quality = 0.82
): Promise<CompressedImage> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not decode selected image.'));
    image.src = dataUrl;
  });

  let { width, height } = img;
  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const [, rawBase64 = ''] = dataUrl.split(',');
    return { base64: rawBase64, mimeType: 'image/jpeg', previewUrl: dataUrl };
  }

  ctx.drawImage(img, 0, 0, width, height);
  const outputUrl = canvas.toDataURL('image/jpeg', quality);
  const [, base64 = ''] = outputUrl.split(',');

  return {
    base64,
    mimeType: 'image/jpeg',
    previewUrl: outputUrl,
  };
}
