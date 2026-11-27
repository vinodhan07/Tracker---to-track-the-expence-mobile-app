/**
 * Converts Indian Rupee float/decimal string or number to integer paise.
 * e.g. 250.50 -> 25050
 */
export function toPaise(rupees: number | string): number {
  if (typeof rupees === 'string') {
    const cleaned = rupees.replace(/[^0-9.-]/g, '');
    const parsed = parseFloat(cleaned);
    if (isNaN(parsed)) return 0;
    return Math.round(parsed * 100);
  }
  return Math.round(rupees * 100);
}

/**
 * Converts integer paise back to rupees float.
 * e.g. 25050 -> 250.50
 */
export function fromPaise(paise: number): number {
  return (paise || 0) / 100;
}

/**
 * Formats integer paise to INR currency string.
 * e.g. 25050 -> ₹250.50 or ₹250
 */
export function formatINR(paise: number, options?: { showDecimals?: boolean; showSign?: boolean }): string {
  const amount = (paise || 0) / 100;
  const absAmount = Math.abs(amount);

  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: options?.showDecimals ? 2 : (absAmount % 1 !== 0 ? 2 : 0),
    maximumFractionDigits: 2,
  }).format(absAmount);

  if (options?.showSign) {
    if (amount > 0) return `+${formatted}`;
    if (amount < 0) return `-${formatted}`;
  } else if (amount < 0) {
    return `-${formatted}`;
  }

  return formatted;
}

/**
 * Format today as YYYY-MM-DD
 */
export function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Format date display
 */
export function formatDateDisplay(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
