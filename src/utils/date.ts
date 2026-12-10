/**
 * Retorna a data local do dispositivo no formato YYYY-MM-DD,
 * evitando que o fuso horário (ex: UTC-3) vire o dia antes da meia-noite local.
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
