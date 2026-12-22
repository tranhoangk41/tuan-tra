'use client';
import { Copy, Printer } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { useEffect, useState } from 'react';
import { BASE, DEMO } from '@/lib/config';
import { toast } from '../overlays';
import { PageHead } from '../ui';

export function Access() {
  const [url, setUrl] = useState('');
  useEffect(() => setUrl(DEMO ? 'https://tranhoangk41.github.io/tuan-tra/' : `${location.origin}${BASE}/`), []);
  if (!url) return null;
  const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
  const copy = () => navigator.clipboard.writeText(url).then(() => toast('Đã sao chép'), () => toast('Không sao chép được, hãy bôi đen link để chép', true));
  return <><PageHead title="Link cho điện thoại"><button className="btn" onClick={() => print()}><Printer className="ic" />In mã QR</button></PageHead>
    <div className="panel"><div className="bd qr"><img src={qr.createDataURL(8, 8)} alt="Mã QR mở app tuần tra" />
      <div><a className="url" href={url} target="_blank" rel="noreferrer">{url}</a><button className="btn noprint" onClick={copy}><Copy className="ic" />Sao chép link</button>
        <ol><li>Nhân viên quét mã bằng camera điện thoại.</li><li>Đăng nhập bằng mã nhân viên hoặc tên đăng nhập.</li><li>Cài app ra màn hình chính theo hướng dẫn trong mục Tài khoản.</li></ol>
        <p className="muted small" style={{ marginTop: 12 }}>Link cố định, dùng được qua 4G và Wi-Fi.</p></div></div></div></>;
}
