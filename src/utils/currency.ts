export function formatTaka(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (Number.isInteger(safe)) {
    return `৳${safe.toLocaleString('en-US')}`;
  }
  return `৳${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
