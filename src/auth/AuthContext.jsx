import { createContext, useContext, useState } from 'react';
import { api, getUser } from '@/api/client';
import { AuthForm } from './AuthForm';

/*
  Who is logged in, for every page: useAuth() gives { user, setUser, logout, openLogin }.
  openLogin() shows the login popup over the current page.
*/
const Ctx = createContext();
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getUser),
    [open, setOpen] = useState(false);
  const logout = () => {
    api.logout();
    setUser(null);
  };
  return (
    <Ctx.Provider value={{ user, setUser, logout, openLogin: () => setOpen(true) }}>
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
