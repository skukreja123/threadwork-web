import { api } from '@/api/client';
import useLoad from '@/hooks/useLoad';

/*
  Admin: the Messages tab. What people sent from the contact form.
*/
export function MessagesTab() {
  const [m, e] = useLoad(api.admin.messages);
  if (e) return <p className="err">{e}</p>;
  if (!m) return <p>Loading…</p>;
  return (
    <div className="stack">
      {!m.length && <div className="box">No messages yet.</div>}
      {m.map((x) => (
        <div key={x.id} className="box">
          <b>{x.name}</b> ({x.email})
          <p className="cap">{new Date(x.created_at).toLocaleString()}</p>
          <p>{x.body}</p>
        </div>
      ))}
    </div>
  );
}
