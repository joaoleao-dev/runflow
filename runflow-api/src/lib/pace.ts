export function formatPace(secondsPerKm: number): string {
  const mins = Math.floor(secondsPerKm / 60);
  const secs = Math.round(secondsPerKm % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}/km`;
}

export function parsePaceRange(raw?: string | null): { min: number | null; max: number | null } {
  if (!raw) return { min: null, max: null };
  const cleaned = raw.trim();
  if (cleaned === '' || cleaned.toUpperCase() === 'X') {
    return { min: null, max: null };
  }

  const matches = [...cleaned.matchAll(/(\d{1,2}):(\d{2})(?::\d{2})?/g)];
  if (matches.length === 0) return { min: null, max: null };

  const values = matches.map((m) => parseInt(m[1], 10) * 60 + parseInt(m[2], 10));
  if (values.length === 1) {
    return { min: values[0], max: values[0] };
  }

  return {
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

export function parseDistanceKm(raw?: string | null): number | null {
  if (!raw) return null;
  const parenMatch = raw.match(/\((\d+(?:[.,]\d+)?)\s*km\)/i);
  if (parenMatch) {
    return parseFloat(parenMatch[1].replace(',', '.'));
  }

  const kmMatch = raw.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*km\b/i);
  if (kmMatch) {
    return parseFloat(kmMatch[1].replace(',', '.'));
  }

  return null;
}
