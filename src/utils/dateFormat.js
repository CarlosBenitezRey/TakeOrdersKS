/**
 * Utilidades compartidas de fechas para el front-end (formato Paraguay: dd/mm/aaaa)
 * y conversión segura a formato ISO (YYYY-MM-DD) para Supabase / PostgreSQL.
 */

export function formatDateDDMMYYYY(value) {
  if (!value) return '';

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    const d = String(value.getDate()).padStart(2, '0');
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const y = value.getFullYear();
    return `${d}/${m}/${y}`;
  }

  const str = String(value).trim();
  if (!str) return '';

  // Ya viene en dd/mm/aaaa
  const dmyMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmyMatch) return str;

  // Viene en YYYY-MM-DD (o ISO timestamp YYYY-MM-DDT...)
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return formatDateDDMMYYYY(parsed);
  }

  return str;
}

export function todayDDMMYYYY(daysAgo = 0) {
  const d = new Date();
  if (daysAgo) d.setDate(d.getDate() - daysAgo);
  return formatDateDDMMYYYY(d);
}

/**
 * Formatea automáticamente mientras el usuario escribe dígitos -> dd/mm/aaaa.
 */
export function maskDateInputDDMMYYYY(raw = '') {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Convierte `dd/mm/aaaa` (o `YYYY-MM-DD`) a `YYYY-MM-DD` validando fecha real de calendario.
 * Devuelve `null` si el formato o la fecha no son válidos.
 */
export function parseDDMMYYYYToISO(raw) {
  const str = String(raw || '').trim();
  if (!str) return null;

  let day;
  let month;
  let year;

  const dmy = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const ymd = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (dmy) {
    day = Number(dmy[1]);
    month = Number(dmy[2]);
    year = Number(dmy[3]);
  } else if (ymd) {
    year = Number(ymd[1]);
    month = Number(ymd[2]);
    day = Number(ymd[3]);
  } else {
    return null;
  }

  const testDate = new Date(year, month - 1, day);
  if (
    Number.isNaN(testDate.getTime()) ||
    testDate.getFullYear() !== year ||
    testDate.getMonth() !== month - 1 ||
    testDate.getDate() !== day
  ) {
    return null;
  }

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Convierte `dd/mm/aaaa` + `HH:MM` a objeto Date local validado.
 */
export function parseDDMMYYYYWithTime(dateStr, timeStr = '00:00') {
  const isoDate = parseDDMMYYYYToISO(dateStr);
  if (!isoDate) return null;

  const timeMatch = String(timeStr || '').trim().match(/^(\d{2}):(\d{2})$/);
  if (!timeMatch) return null;

  const hh = Number(timeMatch[1]);
  const mm = Number(timeMatch[2]);
  if (hh > 23 || mm > 59) return null;

  const [year, month, day] = isoDate.split('-').map(Number);
  const dateObj = new Date(year, month - 1, day, hh, mm, 0, 0);
  if (Number.isNaN(dateObj.getTime())) return null;
  return dateObj;
}
