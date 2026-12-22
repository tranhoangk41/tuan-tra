import { MobileApp } from '@/components/mobile/app';
import { Session } from '@/components/session';

// Trang gốc: app điện thoại cho nhân viên tuần tra
export default function Page() {
  return <Session kind="mobile"><MobileApp /></Session>;
}
