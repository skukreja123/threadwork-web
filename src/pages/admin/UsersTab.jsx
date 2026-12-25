import { api } from '@/api/client';
import useLoad from '@/hooks/useLoad';

/*
  Admin: the Customers and staff tab. Give someone the staff or admin role.
*/
export function UsersTab({ me }) {
  const [u, e, run] = useLoad(api.admin.users);
  if (e) return <p className="err">{e}</p>;
  if (!u) return <p>Loading…</p>;
  return (
    <div className="box tbl">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Plan</th>
            <th>Role</th>
          </tr>
        </thead>
        <tbody>
          {u.map((x) => (
            <tr key={x.id}>
              <td>{x.name}</td>
              <td>{x.email}</td>
              <td>{x.plan}</td>
              <td>
                <select
                  aria-label={'Role for ' + x.name}
                  value={x.role}
                  disabled={x.id === me.id}
                  onChange={async (ev) => {
                    await api.admin.role(x.id, ev.target.value);
                    run();
                  }}
                >
                  {['customer', 'staff', 'admin'].map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
