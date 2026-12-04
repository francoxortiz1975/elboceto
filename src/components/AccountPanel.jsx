import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { LogIn, LogOut, CloudUpload, CloudDownload, Check, AlertCircle, User, ChevronDown } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthModal } from './AuthModal';
import './AccountPanel.css';

// Account, manual save and load. Lives at the bottom of the side bar and inside the ⋮ menu. Loading replaces what you see, so it asks first.
export function AccountPanel({ onSave, onLoad, collapsible = false }) {
  const { user, loading, signOut } = useAuth();
  const [login, setLogin] = useState(false);
  const [open, setOpen] = useState(!collapsible);
  const [ask, setAsk] = useState(false);
  const [state, setState] = useState({ save: 'idle', load: 'idle' });
  if (loading) return null;
  const run = async (kind, fn) => {
    setState((s) => ({ ...s, [kind]: 'busy' }));
    try { await fn(); setState((s) => ({ ...s, [kind]: 'ok' })); } catch (e) { console.error(e); setState((s) => ({ ...s, [kind]: 'error' })); }
    setTimeout(() => setState((s) => ({ ...s, [kind]: 'idle' })), 2200);
  };
  const text = (s, idle, busy, done) => (s === 'busy' ? busy : s === 'ok' ? done : s === 'error' ? 'No se pudo' : idle);
  const icon = (s, Idle) => (s === 'ok' ? <Check size={15} /> : s === 'error' ? <AlertCircle size={15} /> : <Idle size={15} />);

  return (
    <div className="acc">
      {!user ? (
        <button type="button" className="acc-btn" onClick={() => setLogin(true)}><LogIn size={15} /> Iniciar sesión</button>
      ) : (
        <>
          <button type="button" className="acc-who" aria-expanded={open} onClick={() => collapsible && setOpen((v) => !v)} title={user.email}>
            <User size={15} /><span>{user.email}</span>{collapsible && <ChevronDown size={14} className={open ? 'up' : ''} />}
          </button>
          {open && (
            <div className="acc-list">
              {onSave && <button type="button" className="acc-btn" disabled={state.save === 'busy'} onClick={() => run('save', onSave)}>{icon(state.save, CloudUpload)} {text(state.save, 'Guardar en la nube', 'Guardando…', 'Guardado')}</button>}
              {onLoad && !ask && <button type="button" className="acc-btn" disabled={state.load === 'busy'} onClick={() => setAsk(true)}>{icon(state.load, CloudDownload)} {text(state.load, 'Cargar de la nube', 'Cargando…', 'Cargado')}</button>}
              {onLoad && ask && (
                <div className="acc-ask">
                  <span>Esto reemplaza lo que ves por lo guardado en la nube. ¿Seguro?</span>
                  <div><button type="button" className="acc-btn" onClick={() => setAsk(false)}>Cancelar</button><button type="button" className="acc-btn go" onClick={() => { setAsk(false); run('load', onLoad); }}>Cargar</button></div>
                </div>
              )}
              <button type="button" className="acc-btn" onClick={() => signOut()}><LogOut size={15} /> Cerrar sesión</button>
              <small className="acc-note">Tus datos se sincronizan solos.</small>
            </div>
          )}
        </>
      )}
      {login && createPortal(<AuthModal onClose={() => setLogin(false)} />, document.body)}
    </div>
  );
}
