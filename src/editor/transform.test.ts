import { describe, expect, it } from 'vitest';
import { FULL, calculateNewCropBox, copyName, cropToShape, withFormat } from './transform';

const pixels = (crop: typeof FULL, width: number, height: number) => (crop.width * width) / (crop.height * height);
const drag = { clientX: 60, clientY: 40, dragStartX: 0, dragStartY: 0, containerRect: { width: 400, height: 200 } };

describe('cropping', () => {
  it('makes a square square, whatever the shape of the picture', () => {
    for (const [width, height] of [[400, 200], [200, 900], [300, 300]]) {
      expect(pixels(cropToShape(1, width, height), width, height)).toBeCloseTo(1);
      expect(pixels(cropToShape(16 / 9, width, height), width, height)).toBeCloseTo(16 / 9);
    }
    expect(cropToShape(null, 400, 200)).toEqual(FULL);
  });

  it('keeps its shape and its far corner while a corner is dragged', () => {
    const initialCropBox = cropToShape(1, 400, 200);
    const next = calculateNewCropBox({ ...drag, dragType: 'nw', initialCropBox, cropAspectRatio: 1 });
    expect(pixels(next, 400, 200)).toBeCloseTo(1);
    expect(next.left + next.width).toBeCloseTo(initialCropBox.left + initialCropBox.width);
    expect(next.top + next.height).toBeCloseTo(100);
  });

  it('never leaves the picture', () => {
    const next = calculateNewCropBox({ ...drag, clientX: 9999, dragType: 'move', initialCropBox: { left: 0, top: 0, width: 50, height: 50 }, cropAspectRatio: null });
    expect(next).toEqual({ left: 50, top: 20, width: 50, height: 50 });
  });
});

describe('names', () => {
  it('change only when the format does', () => {
    expect(withFormat('a.b/photo.jpeg', 'image/jpeg')).toBe('a.b/photo.jpeg');
    expect(withFormat('a.b/photo.png', 'image/webp')).toBe('a.b/photo.webp');
    expect(withFormat('a.b/photo', 'image/png')).toBe('a.b/photo.png');
    expect(copyName('a.b/photo.png')).toBe('a.b/photo-edited.png');
  });
});
