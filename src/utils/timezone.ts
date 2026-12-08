/**
 * Hospital Timezone & Appointment Date/Time Utilities
 * Converts and validates scheduled appointment wall-clock dates/times consistently
 * against the hospital's configured timezone.
 */

export const DEFAULT_HOSPITAL_TIMEZONE = 'Asia/Kolkata (IST, UTC+05:30)';

const KNOWN_TIMEZONE_ALIASES: Record<string, string> = {
  ist: 'Asia/Kolkata',
  'asia/kolkata': 'Asia/Kolkata',
  'asia/calcutta': 'Asia/Kolkata',
  utc: 'UTC',
  gmt: 'UTC',
  est: 'America/New_York',
  edt: 'America/New_York',
  'america/new_york': 'America/New_York',
  pst: 'America/Los_Angeles',
  pdt: 'America/Los_Angeles',
  'america/los_angeles': 'America/Los_Angeles',
  cst: 'America/Chicago',
  cdt: 'America/Chicago',
  'america/chicago': 'America/Chicago',
  'europe/london': 'Europe/London',
  'europe/berlin': 'Europe/Berlin',
  gst: 'Asia/Dubai',
  'asia/dubai': 'Asia/Dubai',
  sgt: 'Asia/Singapore',
  'asia/singapore': 'Asia/Singapore',
  jst: 'Asia/Tokyo',
  'asia/tokyo': 'Asia/Tokyo',
  aest: 'Australia/Sydney',
  aedt: 'Australia/Sydney',
  'australia/sydney': 'Australia/Sydney',
};

function isSupportedIanaZone(candidate: string): boolean {
  if (!candidate) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function resolveIanaTimezone(rawTimezone?: string): string {
  const raw = (rawTimezone || DEFAULT_HOSPITAL_TIMEZONE).trim();
  if (!raw) return 'Asia/Kolkata';

  // Direct IANA check
  if (isSupportedIanaZone(raw)) return raw;

  // Format like "Asia/Kolkata (IST, UTC+05:30)" or "UTC (Coordinated Universal Time)"
  const leadingToken = raw.split(/\s|\(/)[0]?.trim() || '';
  if (leadingToken && isSupportedIanaZone(leadingToken)) {
    return leadingToken;
  }

  const lower = raw.toLowerCase();
  const leadingLower = leadingToken.toLowerCase();
  if (KNOWN_TIMEZONE_ALIASES[leadingLower]) {
    return KNOWN_TIMEZONE_ALIASES[leadingLower];
  }
  for (const [alias, iana] of Object.entries(KNOWN_TIMEZONE_ALIASES)) {
    if (lower.includes(alias)) return iana;
  }

  return 'Asia/Kolkata';
}

export function getTimezoneShortLabel(rawTimezone?: string): string {
  const raw = (rawTimezone || DEFAULT_HOSPITAL_TIMEZONE).trim();
  const parenMatch = /\(([A-Z/]+)[,)]/.exec(raw);
  if (parenMatch?.[1]) {
    return parenMatch[1];
  }
  const iana = resolveIanaTimezone(raw);
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: iana,
      timeZoneName: 'short',
    }).formatToParts(new Date());
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (tzPart) return tzPart;
  } catch {
    // Fallback below
  }
  return iana;
}

export function formatTime12h(timeStr?: string): string {
  if (!timeStr) return '';
  const m = /^(\d{1,2}):(\d{2})/.exec(timeStr.trim());
  if (!m) return timeStr;
  let h = Number(m[1]);
  const min = m[2];
  if (Number.isNaN(h) || h < 0 || h > 23) return timeStr;
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${min} ${suffix}`;
}

export function isValidCalendarDate(dateStr?: string): boolean {
  if (!dateStr) return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === m - 1 &&
    probe.getUTCDate() === d
  );
}

export function isValidTime24h(timeStr?: string): boolean {
  if (!timeStr) return false;
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(timeStr.trim());
  if (!match) return false;
  const h = Number(match[1]);
  const min = Number(match[2]);
  return h >= 0 && h <= 23 && min >= 0 && min <= 59;
}

function getZonedNumericParts(epochMs: number, ianaZone: string) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: ianaZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(new Date(epochMs));
  const map: Record<string, string> = {};
  parts.forEach((p) => {
    if (p.type !== 'literal') map[p.type] = p.value;
  });
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour === '24' ? '0' : map.hour);
  const minute = Number(map.minute);
  const second = Number(map.second);
  return { year, month, day, hour, minute, second };
}

/**
 * Converts a wall-clock YYYY-MM-DD + HH:mm in the hospital's configured timezone
 * into a deterministic UTC epoch timestamp (milliseconds).
 */
export function zonedDateTimeToUtcMs(
  dateStr?: string,
  timeStr?: string,
  rawTimezone?: string
): number | null {
  if (!isValidCalendarDate(dateStr) || !isValidTime24h(timeStr)) return null;
  const ianaZone = resolveIanaTimezone(rawTimezone);
  const [y, m, d] = dateStr!.trim().split('-').map(Number);
  const [hh, mm] = timeStr!.trim().slice(0, 5).split(':').map(Number);

  const targetAsUtc = Date.UTC(y, m - 1, d, hh, mm, 0, 0);

  // Pass 1 offset calculation
  const p1 = getZonedNumericParts(targetAsUtc, ianaZone);
  const p1AsUtc = Date.UTC(p1.year, p1.month - 1, p1.day, p1.hour, p1.minute, p1.second, 0);
  const offset1 = p1AsUtc - targetAsUtc;
  const candidate1 = targetAsUtc - offset1;

  // Pass 2 offset refinement for DST boundaries
  const p2 = getZonedNumericParts(candidate1, ianaZone);
  const p2AsUtc = Date.UTC(p2.year, p2.month - 1, p2.day, p2.hour, p2.minute, p2.second, 0);
  const offset2 = p2AsUtc - candidate1;
  return targetAsUtc - offset2;
}

export function zonedDateTimeToUtcIso(
  dateStr?: string,
  timeStr?: string,
  rawTimezone?: string
): string | null {
  const ms = zonedDateTimeToUtcMs(dateStr, timeStr, rawTimezone);
  if (ms === null) return null;
  return new Date(ms).toISOString();
}

export function getHospitalDateTimeParts(
  epochMs: number = Date.now(),
  rawTimezone?: string
): {
  dateStr: string;
  timeStr: string;
  time12h: string;
  formattedDateTime: string;
  ianaTimezone: string;
  tzLabel: string;
} {
  const ianaTimezone = resolveIanaTimezone(rawTimezone);
  const tzLabel = getTimezoneShortLabel(rawTimezone);
  const parts = getZonedNumericParts(epochMs, ianaTimezone);
  const dateStr = `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
  const timeStr = `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
  const time12h = formatTime12h(timeStr);
  return {
    dateStr,
    timeStr,
    time12h,
    formattedDateTime: `${dateStr} · ${time12h} (${tzLabel})`,
    ianaTimezone,
    tzLabel,
  };
}

export function formatAppointmentDateTime(
  dateStr?: string,
  timeStr?: string,
  rawTimezone?: string
): string {
  if (!dateStr) return 'Unscheduled';
  const tzLabel = getTimezoneShortLabel(rawTimezone);
  if (!timeStr) return `${dateStr} (${tzLabel})`;
  return `${dateStr} at ${formatTime12h(timeStr)} (${tzLabel})`;
}

export function validateAppointmentDateTime(
  dateStr: string,
  timeStr: string,
  rawTimezone?: string,
  options?: {
    allowPast?: boolean;
    nowMs?: number;
  }
): {
  valid: boolean;
  dateError?: string;
  timeError?: string;
  combinedError?: string;
} {
  const cleanDate = (dateStr || '').trim();
  const cleanTime = (timeStr || '').trim();
  const nowMs = options?.nowMs ?? Date.now();
  const hospNow = getHospitalDateTimeParts(nowMs, rawTimezone);

  if (!cleanDate) {
    return {
      valid: false,
      dateError: 'Please select an appointment date.',
      combinedError: 'Please select an appointment date.',
    };
  }
  if (!isValidCalendarDate(cleanDate)) {
    return {
      valid: false,
      dateError: 'Please enter a valid calendar date (YYYY-MM-DD).',
      combinedError: 'Please enter a valid calendar date.',
    };
  }

  if (!cleanTime) {
    return {
      valid: false,
      timeError: 'Please select an appointment time.',
      combinedError: 'Please select an appointment time.',
    };
  }
  if (!isValidTime24h(cleanTime)) {
    return {
      valid: false,
      timeError: 'Please enter a valid 24-hour time (HH:mm).',
      combinedError: 'Please enter a valid appointment time.',
    };
  }

  if (!options?.allowPast) {
    if (cleanDate < hospNow.dateStr) {
      return {
        valid: false,
        dateError: `Appointment date cannot be earlier than today (${hospNow.dateStr} ${hospNow.tzLabel}).`,
        combinedError: `Appointment date cannot be in the past (${hospNow.tzLabel}).`,
      };
    }

    const scheduledMs = zonedDateTimeToUtcMs(cleanDate, cleanTime, rawTimezone);
    // Allow same-minute current selection (up to 60s grace) so front desk can schedule an immediate slot smoothly
    if (scheduledMs !== null && scheduledMs < nowMs - 60_000) {
      return {
        valid: false,
        timeError: `Appointment time has already passed in hospital timezone (${hospNow.time12h} ${hospNow.tzLabel}).`,
        combinedError: `Selected appointment time (${formatTime12h(cleanTime)}) is in the past for ${hospNow.tzLabel}.`,
      };
    }
  }

  return { valid: true };
}
