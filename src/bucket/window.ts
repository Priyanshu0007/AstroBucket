export interface GridShape {
  columns: number;
  rowHeight: number;
}

const GAP = 10;

/** How many tiles fit across, and how tall a row is. The heights match bucket.css. */
export function gridShape(width: number, layout: 'grid' | 'list', phone: boolean): GridShape {
  if (layout === 'list') return { columns: 1, rowHeight: 48 };
  if (phone) return { columns: 2, rowHeight: 154 };
  return { columns: Math.max(2, Math.floor((width + GAP) / (128 + GAP))), rowHeight: 144 };
}

/** Which files are on screen, so a bucket with 5,000 of them only draws a few dozen. */
export function visibleRange(count: number, { columns, rowHeight }: GridShape, scrollTop: number, height: number, spare = 3) {
  const rows = Math.ceil(count / columns);
  const firstRow = Math.max(0, Math.min(rows - 1, Math.floor(scrollTop / rowHeight) - spare));
  const lastRow = Math.min(rows, Math.ceil((scrollTop + height) / rowHeight) + spare);
  return { from: firstRow * columns, to: Math.min(count, lastRow * columns), before: firstRow * rowHeight, total: rows * rowHeight };
}

/** Where an arrow key goes from here. */
export function stepFrom(index: number, key: string, columns: number, count: number): number {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[key] ?? 0;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  const next = index + step;
  return next < 0 || next >= count ? index : next;
}
