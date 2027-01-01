import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getUser } from '@/api/client';
import { AuthForm } from './AuthForm';
import UpgradeDialog from './UpgradeDialog';
import { plansFrom } from '@/lib/plan';

// the plans (price, limits, where to pay) from last visit, so prices show at once while the server wakes up
const PLANS_KEY = 'naqsh-plans-v1';
const cachedPlans = () => {
  try {
    return JSON.parse(localStorage.getItem(PLANS_KEY));
  } catch {
    return null;
  }
};

/*
  Who is logged in, for every page: useAuth() gives
  { user, setUser, logout, openLogin, plan, refreshPlan, openUpgrade, plans, plansInfo, setPlansInfo }.
  plansInfo is the server's own plan settings from this visit (null until it answers), for the admin's Pro page.
  openLogin() shows the login popup over the current page.
  plan is the signed-in user's plan and what's used ({ plan, pro_until, ai, designs }), or null.
  openUpgrade(reason) shows Naqsh Pro and how to pay; reason ('ai' or 'designs') says what ran out.
  plans is what each plan costs and allows, and where to pay (see plansFrom in lib/plan.js), for everyone.
*/
const Ctx = createContext();
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getUser),
    [open, setOpen] = useState(false),
    [plan, setPlan] = useState(null),
    [upgrade, setUpgrade] = useState(null), // null: closed; otherwise why it opened
    [info, setInfo] = useState(cachedPlans),
    [plansFresh, setPlansFresh] = useState(false); // the server has answered this visit
  const setPlansInfo = useCallback((i) => {
    setInfo(i);
    setPlansFresh(true);
    try {
      localStorage.setItem(PLANS_KEY, JSON.stringify(i));
    } catch {
      // storage blocked: the prices still show, just not on the next visit before the server answers
    }
  }, []);
  useEffect(() => {
    api
      .plans()
      .then(setPlansInfo)
      .catch(() => {});
  }, [setPlansInfo]);
  const plans = plansFrom(info);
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
        plans,
        plansInfo: plansFresh ? info : null,
        setPlansInfo,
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
        <UpgradeDialog
          reason={upgrade}
          user={user}
          plan={plan}
          plans={plans}
          close={() => setUpgrade(null)}
        />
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
