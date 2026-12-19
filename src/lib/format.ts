const nf1 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

export const formatKm = (km: number) => `${nf1.format(km)} km`;
export const formatMeters = (m: number) => `${Math.round(m)} m`;

/** 210 -> "3 h 30", 120 -> "2 h", 45 -> "45 min" */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${nf1.format(bytes / 1024 / 1024)} Mo`;
}
