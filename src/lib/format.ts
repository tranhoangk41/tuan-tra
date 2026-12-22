import type { Incident, Severity, Status } from './types';

// Đổi tên trạng thái, mức độ: sửa ở đây
export const STATUS: Record<Status, string> = { new: 'Chờ cải thiện', in_progress: 'Đang cải thiện', resolved: 'Đã cải thiện', closed: 'Đã đóng' };
export const SEVERITY: Record<Severity, string> = { low: 'Thấp', normal: 'Bình thường', high: 'Cao', urgent: 'Khẩn cấp' };
export const FILTERS: Record<string, string> = { '': 'Tất cả', ...STATUS, overdue: 'Quá hạn' };

type D = string | Date | null | undefined;
export const fmtDate = (d: D) => d ? new Date(d).toLocaleDateString('vi-VN') : '';
export const fmtTime = (d: D) => d ? new Date(d).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
export function timeAgo(t: string) {
  const m = (Date.now() - new Date(t).getTime()) / 60000;
  if (m < 1) return 'vừa xong';
  if (m < 60) return Math.floor(m) + ' phút trước';
  if (m < 1440) return Math.floor(m / 60) + ' giờ trước';
  return fmtTime(t);
}
/** YYYY-MM-DD theo giờ máy */
export const isoDay = (d: Date = new Date()) => d.toLocaleDateString('sv-SE');
export const isoMonth = (d: Date = new Date()) => isoDay(d).slice(0, 7);
export const isOpen = (i: Pick<Incident, 'status'>) => i.status === 'new' || i.status === 'in_progress';
export const isOverdue = (i: Pick<Incident, 'status' | 'due_date'>) => isOpen(i) && !!i.due_date && i.due_date < isoDay();
/** Còn bao nhiêu ngày tới hạn: "Trễ 3 ngày", "Hôm nay", "Còn 2 ngày" */
export function dueText(due: string) {
  const d = Math.round((+new Date(due + 'T00:00:00') - +new Date(isoDay() + 'T00:00:00')) / 864e5);
  return d < 0 ? `Trễ ${-d} ngày` : d ? `Còn ${d} ngày` : 'Hôm nay';
}
export const code = (id: number | string) => '#' + String(id).padStart(4, '0');
export const locText = (i: Incident) => [i.zone_name, i.building_name, i.floor_name].filter(Boolean).join(' › ') + (i.location_note ? ` (${i.location_note})` : '');
export const personName = (p?: { full_name: string; employee_code: string | null } | null) => p ? p.full_name + (p.employee_code ? ` (${p.employee_code})` : '') : '';
export const initials = (name?: string) => (name || '?').trim().split(/\s+/).slice(-2).map(w => w[0]).join('').toUpperCase();
export const errText = (e: unknown) => e instanceof Error ? e.message : String(e);
