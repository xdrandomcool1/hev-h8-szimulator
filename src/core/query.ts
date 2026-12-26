const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
export const param = (k: string, d = ''): string => q.get(k) ?? d;
export const paramNum = (k: string, d: number): number => { const v = q.get(k); return v === null || v === '' || Number.isNaN(+v) ? d : +v; };
export const flag = (k: string): boolean => q.has(k) && q.get(k) !== '0';
