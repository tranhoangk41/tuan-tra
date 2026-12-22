export type Status = 'new' | 'in_progress' | 'resolved' | 'closed';
export type Severity = 'low' | 'normal' | 'high' | 'urgent';

export interface User {
  id: string; username: string; full_name: string; employee_code: string | null; phone: string | null;
  role: 'admin' | 'staff'; department_id: number | null; department_name?: string;
  can_report: boolean; can_handle: boolean; active: boolean; must_change_password: boolean;
}
export interface Named { id: number; name: string }
export interface Locations {
  zones: Named[]; buildings: (Named & { zone_id: number })[]; floors: (Named & { building_id: number })[];
  departments: Named[]; categories: Named[];
}
export type LocTable = keyof Locations;
export interface Photo { path: string; phase: 'report' | 'progress' | 'after'; update_id: number | null }
export interface Update {
  id: number; user_id: string; note: string | null; status_to: Status | null; created_at: string;
  full_name?: string; employee_code?: string | null; photos: string[];
}
export interface Incident {
  id: number; title: string; description: string | null; status: Status; severity: Severity;
  category_id: number | null; zone_id: number | null; building_id: number | null; floor_id: number | null; department_id: number | null;
  location_note: string | null; self_handled: boolean; improve_note: string | null; due_date: string | null;
  reporter_id: string; created_at: string; resolved_at: string | null; photos_purged: boolean;
  zone_name?: string; building_name?: string; floor_name?: string; department_name?: string; category_name?: string;
  reporter_name?: string; reporter_code?: string | null;
  assignees: Pick<User, 'id' | 'full_name' | 'employee_code'>[]; assignee_names: string;
  photos: Photo[]; before: string[]; after: string[]; thumb?: string; updates: Update[];
}
export interface Notification { id: number; incident_id: number; message: string; read: boolean; created_at: string }
export interface Me { user: User; impersonating: boolean }
export type Counts = Record<Status | 'overdue' | '', number>;
export interface IncidentFilter {
  status?: string; q?: string; zone_id?: string; department_id?: string; category_id?: string; from?: string; to?: string;
  mine?: 'assigned' | 'reported'; limit?: number;
}
