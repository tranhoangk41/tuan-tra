// Web không dùng kênh thời gian thực của Supabase. Tệp này thay cho @supabase/realtime-js
// (khai báo ở next.config.ts) để app nhẹ hơn khi tải trên điện thoại.
export class RealtimeClient {
  setAuth() { return Promise.resolve(); }
}
