import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getUser } from '@/api/client';
import { AuthForm } from './AuthForm';
import UpgradeDialog from './UpgradeDialog';

/*
  Who is logged in, for every page: useAuth() gives
  { user, setUser, logout, openLogin, plan, refreshPlan, openUpgrade }.
  openLogin() shows the login popup over the current page.
  plan is the signed-in user's plan and what's used ({ plan, pro_until, ai, designs }), or null.
  openUpgrade(reason) shows Naqsh Pro and how to pay; reason ('ai' or 'designs') says what ran out.
*/
const Ctx = createContext();
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getUser),
    [open, setOpen] = useState(false),
    [plan, setPlan] = useState(null),
    [upgrade, setUpgrade] = useState(null); // null: closed; otherwise why it opened
  const refreshPlan = useCallback(() => {
    if (!getUser()) return Promise.resolve(setPlan(null));
    return api
      .plan()
      .then(setPlan)
      .catch(() => setPlan(null));
  }, []);
  useEffect(() => {
    refreshPlan();
  }, [user?.id, refreshPlan]);
  const logout = () => {
    api.logout();
    setUser(null);
  };
  const openUpgrade = (reason = 'plans') => (getUser() ? setUpgrade(reason) : setOpen(true));
  return (
    <Ctx.Provider
      value={{
        user,
        setUser,
        logout,
        openLogin: () => setOpen(true),
        plan,
        refreshPlan,
        openUpgrade,
      }}
    >
      {children}
      {open && (
        <AuthModal
          close={() => setOpen(false)}
          done={(u) => {
            setUser(u);
            setOpen(false);
          }}
        />
      )}
      {upgrade && user && (
        <UpgradeDialog reason={upgrade} user={user} plan={plan} close={() => setUpgrade(null)} />
      )}
    </Ctx.Provider>
  );
}

function AuthModal({ close, done }) {
  const [mode, setMode] = useState('login');
  return (
    <div className="modal" onClick={close}>
      <div
        className="box authbox"
        role="dialog"
        aria-label="Account"
        onClick={(e) => e.stopPropagation()}
      >
        <button className="x" onClick={close} aria-label="Close">
          ×
        </button>
        <AuthForm mode={mode} onModeChange={setMode} onDone={done} />
      </div>
    </div>
  );
}
