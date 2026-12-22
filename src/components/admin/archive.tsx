'use client';
import { Download, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { DEMO } from '@/lib/config';
import { db } from '@/lib/db';
import { errText, isoMonth } from '@/lib/format';
import { useLoad } from '@/lib/hooks';
import { photoUsage, removePhotos } from '@/lib/photos';
import { exportMonth, periodRange, purgeable } from '@/lib/report';
import { ask, toast } from '../overlays';
import { useSession } from '../session';
import { PageHead, Panel } from '../ui';

const exported = new Set<string>(); // các tháng đã tải báo cáo trong lần mở này

export function ArchivePage() {
  const { loc } = useSession();
  const [month, setMonth] = useState(() => { const d = new Date(); return isoMonth(new Date(d.getFullYear(), d.getMonth() - 1, 1)); });
  const [log, setLog] = useState(''), [busy, setBusy] = useState(false);
  const [usage, reload] = useLoad(photoUsage, []);
  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn(); } catch (e) { setLog(''); toast(errText(e), true); } setBusy(false); };

  const save = () => DEMO ? toast('Bản xem thử: tải file chạy ở bản chính thức') : run(async () => {
    const r = await exportMonth(loc, month, setLog); exported.add(month);
    setLog(`Đã tải báo cáo ${r.label}: ${r.incidents} bất thường, ${r.photos} ảnh. Hãy lưu file vào nơi an toàn rồi mới bấm Xóa ảnh.`);
  });
  const purge = async () => {
    const r = periodRange('month', month);
    if (!await ask({ title: `Xóa ảnh của ${r.label.toLowerCase()}?`, text: 'Ảnh của các bất thường đã cải thiện hoặc đã đóng sẽ bị xóa, không lấy lại được. Hãy chắc chắn file .zip đã được lưu cẩn thận.', ok: 'Xóa ảnh', danger: true })) return;
    run(async () => {
      const rows = await purgeable(r), paths = rows.flatMap(i => i.photos.map(p => p.path));
      await removePhotos(paths, n => setLog(`Đã xóa ${n}/${paths.length} ảnh...`));
      for (let k = 0; k < rows.length; k += 200) await db.markPurged(rows.slice(k, k + 200).map(i => i.id));
      setLog(''); toast(`Đã xóa ${paths.length} ảnh của ${rows.length} bất thường`); reload();
    });
  };
  return <><PageHead title="Báo cáo tháng, dọn ảnh" sub="Làm mỗi tháng một lần để luôn nằm trong gói miễn phí" />
    {!usage && <p className="muted">Đang tính dung lượng ảnh...</p>}
    {usage?.map(u => <Panel key={u.name} title={u.name}><div className="meter"><i className={u.mb > u.limitMb * .8 ? 'hot' : ''} style={{ width: `${Math.min(100, u.mb / u.limitMb * 100)}%` }} /></div><b>{u.mb} MB</b> trên {u.limitMb} MB miễn phí, {u.files} ảnh{u.note && <p className="muted small" style={{ margin: '4px 0 0' }}>{u.note}</p>}</Panel>)}
    <Panel title="Lưu báo cáo rồi dọn ảnh" right={<label className="row muted">Tháng <input type="month" value={month} disabled={busy} onChange={e => e.target.value && setMonth(e.target.value)} style={{ width: 170, minHeight: 36, paddingBlock: 4 }} /></label>}>
      <div className="job" style={{ border: 0, paddingTop: 0 }}><b>1</b><div><b>Tải báo cáo tháng</b><p>File .zip gồm Excel chi tiết, tổng kết và toàn bộ ảnh. Lưu lên Google Drive hoặc USB.</p></div><button className="btn primary" disabled={busy} onClick={save}><Download className="ic" />Tải báo cáo</button></div>
      <div className="job"><b>2</b><div><b>Xóa ảnh của tháng này khỏi hệ thống</b><p>Chỉ xóa ảnh của việc đã cải thiện hoặc đã đóng. Dữ liệu, quá trình và thống kê giữ nguyên. Ảnh của việc đang tồn được giữ lại. Nút chỉ bật sau khi đã tải xong báo cáo của đúng tháng.</p></div><button className="btn danger" disabled={busy || !exported.has(month)} onClick={purge}><Trash2 className="ic" />Xóa ảnh</button></div>
      {log && <div className="muted small" role="status">{log}</div>}</Panel></>;
}
