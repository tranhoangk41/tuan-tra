'use client';
import { db } from '@/lib/db';
import { useLoad } from '@/lib/hooks';
import { ActionForm, BeforeAfter, FlowBar, InfoBox, Timeline } from '../incident';
import { useSession } from '../session';

export function Detail({ id }: { id: string }) {
  const { reloadUnread } = useSession();
  const [i, reload] = useLoad(async () => { const x = await db.incident(id); reloadUnread(); return x; }, [id]);
  if (!i) return <p className="muted pad">Đang tải...</p>;
  return <div className="pad"><h2>{i.title}</h2><FlowBar status={i.status} /><BeforeAfter i={i} />
    {i.description && <p className="desc">{i.description}</p>}
    <ActionForm i={i} onDone={reload} /><InfoBox i={i} />
    <h3 className="sect">Quá trình</h3><Timeline i={i} /></div>;
}
