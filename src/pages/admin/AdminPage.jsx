import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import AdminOverview from './AdminOverview';
import useLoad from '@/hooks/useLoad';
import { OrdersTab } from './OrdersTab';
import { ProductsTab } from './ProductsTab';
import { UsersTab } from './UsersTab';
import { DesignsTab } from './DesignsTab';
import { PicksTab } from './PicksTab';
import { MessagesTab } from './MessagesTab';
import { ProTab } from './ProTab';
import { FoundingTab } from './FoundingTab';
import AlertsBell from './AlertsBell';
import useAdminAlerts from './useAdminAlerts';

/*
  The staff workbench (/admin): a rail on the left, one tab on the right. Each tab is its own file here.
  Staff see the overview and orders; admins see everything.
*/
export default function Admin() {
  const { user, openLogin } = useAuth();
  if (!user || !['admin', 'staff'].includes(user.role))
    return (
      <div className="wrap pad">
        <div className="box">
          <h3>Staff area</h3>
          <p>Log in with an admin or staff account to continue.</p>
          <button className="btn" onClick={openLogin}>
            Log in
          </button>{' '}
          <Link to="/" className="btn ghost">
            Back home
          </Link>
        </div>
      </div>
    );
  return <Portal user={user} />;
}

const TABS = [
  ['overview', 'Overview'],
  ['orders', 'Orders'],
  ['products', 'Products', true],
  ['designs', 'Designs', true],
  ['picks', 'Popular picks', true],
  ['users', 'Customers and staff', true],
  ['pro', 'Naqsh Pro', true],
  ['founding', 'Founding 100', true],
  ['messages', 'Messages', true],
];
/** The staff workbench: a rail on the left, the chosen page on the right. Staff see the overview and orders. */
function Portal({ user }) {
  const [tab, setTab] = useState('overview'),
    [o, e, run] = useLoad(api.admin.orders),
    [filter, setFilter] = useState({ status: 'all', q: '' });
  const tabs = TABS.filter((t) => !t[2] || user.role === 'admin'),
    waiting = o ? o.filter((x) => x.status === 'new').length : 0,
    alerts = useAdminAlerts(user),
    // unread counts on the tabs they belong to (orders keep their "new" count)
    unreadOn = (k) => alerts.unread.filter((a) => a.tab === k).length;
  const openOrders = (status, q = '') => {
    setFilter({ status, q });
    setTab('orders');
    window.scrollTo(0, 0);
  };
  return (
    <div className="admin">
      <aside className="arail">
        <div className="ahead">
          <p className="abrand">Workshop</p>
          <AlertsBell
            {...alerts}
            onOpen={(t) => {
              setTab(t);
              if (t === 'orders') run();
              window.scrollTo(0, 0);
            }}
          />
        </div>
        <nav aria-label="Admin">
          {tabs.map(([k, l]) => (
            <button
              key={k}
              type="button"
              className={tab === k ? 'on' : ''}
              aria-current={tab === k ? 'page' : undefined}
              onClick={() => setTab(k)}
            >
              {l}
              {k === 'orders' && waiting > 0 && <b aria-label={waiting + ' new'}>{waiting}</b>}
              {k !== 'orders' && unreadOn(k) > 0 && (
                <b aria-label={unreadOn(k) + ' unread'}>{unreadOn(k)}</b>
              )}
            </button>
          ))}
        </nav>
        <p className="awho">
          {user.name}
          <span>{user.role === 'admin' ? 'Admin' : 'Staff'}</span>
        </p>
      </aside>
      <main className="amain">
        {(tab === 'overview' || tab === 'orders') &&
          (e ? (
            <p className="err">Orders could not be loaded: {e}</p>
          ) : !o ? (
            <p className="mu">Loading orders…</p>
          ) : tab === 'overview' ? (
            <AdminOverview orders={o} onOpenOrders={openOrders} />
          ) : (
            <OrdersTab o={o} run={run} filter={filter} setFilter={setFilter} />
          ))}
        {tab === 'products' && (
          <>
            <header className="atop">
              <h2>Products</h2>
            </header>
            <ProductsTab />
          </>
        )}
        {tab === 'designs' && (
          <>
            <header className="atop">
              <h2>Designs</h2>
            </header>
            <DesignsTab />
          </>
        )}
        {tab === 'picks' && (
          <>
            <header className="atop">
              <h2>Popular picks</h2>
            </header>
            <PicksTab />
          </>
        )}
        {tab === 'users' && (
          <>
            <header className="atop">
              <h2>Customers and staff</h2>
            </header>
            <UsersTab me={user} />
          </>
        )}
        {tab === 'pro' && (
          <>
            <header className="atop">
              <h2>Naqsh Pro</h2>
            </header>
            <ProTab onCustomers={() => setTab('users')} />
          </>
        )}
        {tab === 'founding' && (
          <>
            <header className="atop">
              <h2>Founding 100</h2>
            </header>
            <FoundingTab />
          </>
        )}
        {tab === 'messages' && (
          <>
            <header className="atop">
              <h2>Messages</h2>
            </header>
            <MessagesTab />
          </>
        )}
      </main>
    </div>
  );
}
