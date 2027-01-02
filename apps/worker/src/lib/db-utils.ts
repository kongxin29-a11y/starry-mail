export function chunk<T>(items: T[], size = 80): T[][] {
  const step = Math.max(1, Math.floor(size) || 80);
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += step) {
    out.push(items.slice(i, i + step));
  }
  return out;
}
