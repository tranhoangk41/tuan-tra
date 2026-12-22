'use client';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { db } from '@/lib/db';
import { errText } from '@/lib/format';
import type { LocTable, Named } from '@/lib/types';
import { ask, askText, toast } from '../overlays';
import { useSession } from '../session';
import { PageHead, Panel } from '../ui';

const LABEL: Record<LocTable, string> = { zones: 'khu', buildings: 'tòa', floors: 'tầng', departments: 'bộ phận', categories: 'loại bất thường' };
/** "1-10" -> Tầng 1..Tầng 10; "B1,B2" -> B1, B2 */
export function floorNames(v: string): string[] {
  const m = v.match(/^(\d+)\s*-\s*(\d+)$/);
  if (m) return Array.from({ length: Math.max(0, Math.min(200, +m[2] - +m[1] + 1)) }, (_, k) => `Tầng ${+m[1] + k}`);
  return v.split(',').map(s => s.trim()).filter(Boolean);
}

export function LocationsPage() {
  const { loc, reloadLoc } = useSession();
  const run = async (fn: () => Promise<unknown>) => { try { await fn(); await reloadLoc(); } catch (e) { toast(errText(e), true); } };
  const add = async (t: LocTable, parent: object = {}) => {
    const v = await askText({ title: 'Thêm ' + LABEL[t], ok: 'Thêm', placeholder: t === 'floors' ? 'VD: Tầng 1 hoặc 1-10' : 'Tên ' + LABEL[t] });
    const names = v ? (t === 'floors' ? floorNames(v) : [v]) : [];
    if (names.length) run(() => db.addLoc(t, names.map(name => ({ name, ...parent }))));
  };
  const rename = async (t: LocTable, x: Named) => { const v = await askText({ title: 'Đổi tên ' + LABEL[t], ok: 'Lưu', value: x.name }); if (v) run(() => db.renameLoc(t, x.id, v)); };
  const remove = async (t: LocTable, x: Named) => {
    if (await ask({ title: `Xóa ${LABEL[t]} "${x.name}"?`, text: 'Các mục con cũng bị xóa. Bất thường cũ vẫn giữ nhưng mất tên vị trí hoặc loại này.', ok: 'Xóa', danger: true })) run(() => db.deleteLoc(t, x.id));
  };
  const addBtn = (t: LocTable, text: string, parent?: object) => <button className="btn small" onClick={() => add(t, parent)}><Plus className="ic s" />{text}</button>;
  const items = <T extends Named>(t: LocTable, list: T[], child?: (x: T) => ReactNode) => list.map(x => <li key={x.id}><div className="n"><span>{x.name}</span>
    <button className="btn icon small ghost" title="Đổi tên" aria-label={`Đổi tên ${x.name}`} onClick={() => rename(t, x)}><Pencil className="ic s" /></button>
    <button className="btn icon small ghost" title="Xóa" aria-label={`Xóa ${x.name}`} onClick={() => remove(t, x)}><Trash2 className="ic s" /></button></div>{child && <ul>{child(x)}</ul>}</li>);
  const box = (title: string, list: ReactNode, btn: ReactNode, hint: string) => <Panel title={title} right={btn}><ul className="tree">{list}</ul><p className="muted small" style={{ margin: '12px 0 0' }}>{hint}</p></Panel>;
  return <><PageHead title="Vị trí, bộ phận, loại" /><div className="cols">
    {box('Khu, tòa, tầng', items('zones', loc.zones, z => <>{items('buildings', loc.buildings.filter(b => b.zone_id === z.id), b => <>{items('floors', loc.floors.filter(f => f.building_id === b.id))}<li>{addBtn('floors', 'Tầng', { building_id: b.id })}</li></>)}<li>{addBtn('buildings', 'Tòa', { zone_id: z.id })}</li></>), addBtn('zones', 'Thêm khu'), 'Thêm nhiều tầng một lần: nhập 1-10 hoặc B1,B2,Tầng thượng.')}
    <div className="stack">{box('Bộ phận phụ trách', items('departments', loc.departments), addBtn('departments', 'Thêm bộ phận'), 'Gán nhân viên vào bộ phận ở mục Nhân viên. Khi giao việc mà không chọn ai, cả bộ phận sẽ nhận.')}
      {box('Loại bất thường', items('categories', loc.categories), addBtn('categories', 'Thêm loại'), 'Dùng để tổng kết và so sánh theo loại.')}</div></div></>;
}
