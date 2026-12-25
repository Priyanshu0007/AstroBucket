export interface ImageTransformOptions {
  rotate: number;
  flipH: boolean;
  flipV: boolean;
  cropBox: { left: number; top: number; width: number; height: number };
  targetWidth: number;
  targetHeight: number;
}

/**
 * Applies rotation, flipping, and cropping transformations to an image element
 * and draws the result on a new canvas.
 */
export function drawTransformedImage(
  originalImage: HTMLImageElement,
  options: ImageTransformOptions
): HTMLCanvasElement | null {
  const { rotate, flipH, flipV, cropBox, targetWidth, targetHeight } = options;
  const isRotated90 = rotate === 90 || rotate === 270;
  
  const tempCanvas = document.createElement('canvas');
  const tempCtx = tempCanvas.getContext('2d');
  if (!tempCtx) return null;
  
  const rotW = isRotated90 ? originalImage.naturalHeight : originalImage.naturalWidth;
  const rotH = isRotated90 ? originalImage.naturalWidth : originalImage.naturalHeight;
  tempCanvas.width = rotW;
  tempCanvas.height = rotH;
  
  tempCtx.translate(rotW / 2, rotH / 2);
  tempCtx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  tempCtx.rotate((rotate * Math.PI) / 180);
  tempCtx.drawImage(
    originalImage,
    -originalImage.naturalWidth / 2,
    -originalImage.naturalHeight / 2
  );
  
  const sX = (cropBox.left / 100) * rotW;
  const sY = (cropBox.top / 100) * rotH;
  const sW = (cropBox.width / 100) * rotW;
  const sH = (cropBox.height / 100) * rotH;
  
  const finalCanvas = document.createElement('canvas');
  const finalCtx = finalCanvas.getContext('2d');
  if (!finalCtx) return null;
  
  const finalW = (targetWidth && targetWidth > 0) ? targetWidth : rotW;
  const finalH = (targetHeight && targetHeight > 0) ? targetHeight : rotH;

  finalCanvas.width = finalW || 1;
  finalCanvas.height = finalH || 1;
  
  finalCtx.drawImage(
    tempCanvas,
    sX, sY, sW, sH,
    0, 0, finalW, finalH
  );
  
  return finalCanvas;
}

export const FULL = { left: 0, top: 0, width: 100, height: 100 };
export type Crop = typeof FULL;

/** The largest crop of this shape that fits, in the middle. A ratio of null means the whole picture. */
export function cropToShape(ratio: number | null, width: number, height: number): Crop {
  if (!ratio) return FULL;
  // The crop is stored in percent, so the picture's own shape has to be taken out of the sum.
  const shape = ratio / (width / height);
  const crop = shape >= 1 ? { width: 100, height: 100 / shape } : { width: 100 * shape, height: 100 };
  return { ...crop, left: (100 - crop.width) / 2, top: (100 - crop.height) / 2 };
}

export type Format = 'image/webp' | 'image/jpeg' | 'image/png';
export const EXTENSION: Record<Format, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };

/** Keeps "jpeg" as it is, so saving in the same format doesn't change the name. */
export function withFormat(path: string, format: Format): string {
  const dot = path.lastIndexOf('.');
  const [stem, extension] = dot > path.lastIndexOf('/') ? [path.slice(0, dot), path.slice(dot + 1).toLowerCase()] : [path, ''];
  if (format === 'image/jpeg' && extension === 'jpeg') return path;
  return extension === EXTENSION[format] ? path : `${stem}.${EXTENSION[format]}`;
}

/** "a/photo.png" gives "a/photo-edited.png". */
export const copyName = (path: string) => path.replace(/(\.[^./]+)?$/, '-edited$1');

export interface CropDragOptions {
  dragType: 'move' | 'nw' | 'ne' | 'sw' | 'se';
  clientX: number;
  clientY: number;
  dragStartX: number;
  dragStartY: number;
  containerRect: { width: number; height: number };
  initialCropBox: { left: number; top: number; width: number; height: number };
  cropAspectRatio: number | null;
}

/**
 * Calculates the new crop box values based on coordinate drag offsets.
 */
export function calculateNewCropBox(options: CropDragOptions) {
  const { dragType, clientX, clientY, dragStartX, dragStartY, containerRect, initialCropBox } = options;
  // A shape in pixels, as a shape in percent of this picture.
  const cropAspectRatio = options.cropAspectRatio && options.cropAspectRatio / (containerRect.width / containerRect.height);
  const pctX = ((clientX - dragStartX) / containerRect.width) * 100;
  const pctY = ((clientY - dragStartY) / containerRect.height) * 100;
  
  let left = initialCropBox.left;
  let top = initialCropBox.top;
  let width = initialCropBox.width;
  let height = initialCropBox.height;
  
  const minSize = 5;
  
  if (dragType === 'move') {
    left = Math.max(0, Math.min(100 - width, left + pctX));
    top = Math.max(0, Math.min(100 - height, top + pctY));
  } else {
    if (dragType === 'nw') {
      const maxLeft = initialCropBox.left + initialCropBox.width - minSize;
      const maxTop = initialCropBox.top + initialCropBox.height - minSize;
      
      left = Math.max(0, Math.min(maxLeft, left + pctX));
      top = Math.max(0, Math.min(maxTop, top + pctY));
      width = initialCropBox.left + initialCropBox.width - left;
      height = initialCropBox.top + initialCropBox.height - top;
    } else if (dragType === 'ne') {
      const maxTop = initialCropBox.top + initialCropBox.height - minSize;
      const maxWidth = 100 - left;
      
      top = Math.max(0, Math.min(maxTop, top + pctY));
      width = Math.max(minSize, Math.min(maxWidth, width + pctX));
      height = initialCropBox.top + initialCropBox.height - top;
    } else if (dragType === 'sw') {
      const maxLeft = initialCropBox.left + initialCropBox.width - minSize;
      const maxHeight = 100 - top;
      
      left = Math.max(0, Math.min(maxLeft, left + pctX));
      width = initialCropBox.left + initialCropBox.width - left;
      height = Math.max(minSize, Math.min(maxHeight, height + pctY));
    } else if (dragType === 'se') {
      const maxWidth = 100 - left;
      const maxHeight = 100 - top;
      
      width = Math.max(minSize, Math.min(maxWidth, width + pctX));
      height = Math.max(minSize, Math.min(maxHeight, height + pctY));
    }
    
    if (cropAspectRatio) {
      // The corner opposite the one being dragged stays where it is.
      const right = initialCropBox.left + initialCropBox.width;
      const bottom = initialCropBox.top + initialCropBox.height;
      const fromTop = dragType === 'sw' || dragType === 'se';
      const fromLeft = dragType === 'ne' || dragType === 'se';
      const room = fromTop ? 100 - initialCropBox.top : bottom;
      height = Math.min(width / cropAspectRatio, room);
      width = height * cropAspectRatio;
      top = fromTop ? initialCropBox.top : bottom - height;
      left = fromLeft ? initialCropBox.left : right - width;
    }
  }
  
  return { left, top, width, height };
}
