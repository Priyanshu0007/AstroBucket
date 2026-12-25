import { extensionOf } from '../data/kinds';
import { LARGEST_LINK } from '../data/links';

const SIDES = [4096, 3072, 2048];

export const canShrink = (file: File) => ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'avif'].includes(extensionOf(file.name));

/** Makes a big image small enough for a link: a WebP, no more than 4096 pixels on its longest side. */
export async function shrinkImage(file: File): Promise<File> {
  const image = await createImageBitmap(file);
  try {
    for (const side of SIDES) {
      const scale = Math.min(1, side / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86));
      if (blob && blob.size <= LARGEST_LINK) {
        const extension = blob.type === 'image/webp' ? 'webp' : 'png';
        return new File([blob], file.name.replace(/\.[^.]+$/, `.${extension}`), { type: blob.type });
      }
    }
  } finally {
    image.close();
  }
  throw new Error("This image couldn't be made small enough.");
}
