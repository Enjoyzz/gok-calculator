// Число как в игре: 399, 1,857K, 30,109K, 611,23K, 4,873M. Хвост отбрасывается, не округляется.
export function formatGameNumber(n) {
  if (n < 1000) return String(n);
  const [unit, suffix] = n < 1_000_000 ? [1000, 'K'] : [1_000_000, 'M'];
  const digits = suffix === 'K' && n >= 100_000 ? 2 : 3;
  const scale = 10 ** digits;
  const value = Math.floor(n / (unit / scale)) / scale;
  return value.toLocaleString('ru-RU', {maximumFractionDigits: digits}) + suffix;
}
