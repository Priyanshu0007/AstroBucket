const KB = 1024;
export const MB = KB * KB;

/** "812 bytes", "48 KB", "1.4 MB". */
export function formatSize(bytes: number): string {
  if (bytes < KB) return bytes === 1 ? '1 byte' : `${bytes} bytes`;
  const kb = bytes / KB;
  if (kb < 1000) return `${kb < 10 ? Number(kb.toFixed(1)) : Math.round(kb)} KB`;
  const mb = bytes / MB;
  return `${mb < 100 ? Number(mb.toFixed(1)) : Math.round(mb)} MB`;
}

export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** "Just now", "12 minutes ago", "Yesterday", "Monday", "14 December". */
export function formatWhen(iso: string, now = new Date()): string {
  const then = new Date(iso);
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${count(minutes, 'minute')} ago`;

  const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(then)) / 86_400_000);
  if (days === 0) return `${count(Math.floor(minutes / 60), 'hour')} ago`;
  if (days === 1) return 'Yesterday';
  if (days < 7) return then.toLocaleDateString(undefined, { weekday: 'long' });
  const sameYear = then.getFullYear() === now.getFullYear();
  return then.toLocaleDateString(undefined, { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) });
}
