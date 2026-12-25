import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '@/api/client';

/*
  /open/<id>: where a shared design link (/s/<id>) sends people when the link's page couldn't read the design in
  time (the free server waking up). This page waits as long as it takes, then opens the design in the studio.
*/
export default function OpenDesignPage() {
  const { id } = useParams(),
    nav = useNavigate(),
    [err, setErr] = useState('');
  useEffect(() => {
    api.designs
      .get(id)
      .then((d) => nav(`/design/${d.product_id}?design=${d.id}`, { replace: true }))
      .catch((e) => setErr(e.message));
  }, [id, nav]);
  return (
    <main className="wrap pad">
      <div className="box">
        {err ? (
          <>
            <h2>This design isn’t available</h2>
            <p className="mu">
              {err}. Its owner may have taken it down. You can start your own instead.
            </p>
            <Link className="btn" to="/designs">
              See ready designs
            </Link>
          </>
        ) : (
          <p className="waking" role="status">
            Opening the design… the first visit can take up to a minute.
          </p>
        )}
      </div>
    </main>
  );
}
