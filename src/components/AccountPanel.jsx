import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { LogIn, LogOut, CloudUpload, CloudDownload, Check, AlertCircle, User, ChevronDown } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthModal } from './AuthModal';
import './AccountPanel.css';

// Account, manual upload and download (notes and canvas; the plan syncs by itself). Lives at the bottom of the side bar and inside the
// ⋮ menu. Both replace one side with the other, so both ask first, and the names say which way things travel.
export function AccountPanel({ onSave, onLoad, collapsible = false }) {
  const { user, loading, signOut } = useAuth();
  const [login, setLogin] = useState(false);
  const [open, setOpen] = useState(!collapsible);
  const [ask, setAsk] = useState(null); // null | 'save' | 'load'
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
              {!ask && onSave && <button type="button" className="acc-btn" disabled={state.save === 'busy'} onClick={() => setAsk('save')}>{icon(state.save, CloudUpload)} {text(state.save, 'Subir a la nube', 'Subiendo…', 'Subido')}</button>}
              {!ask && onLoad && <button type="button" className="acc-btn" disabled={state.load === 'busy'} onClick={() => setAsk('load')}>{icon(state.load, CloudDownload)} {text(state.load, 'Descargar de la nube', 'Descargando…', 'Descargado')}</button>}
              {ask && (
                <div className="acc-ask warn" role="alertdialog" aria-label="Confirmar">
                  <strong>{ask === 'save' ? '¿Subir a la nube?' : '¿Descargar de la nube?'}</strong>
                  <span>{ask === 'save' ? 'Este dispositivo → nube. Las notas y el lienzo de la nube quedan como los de aquí: lo que no esté aquí se borra.' : 'Nube → este dispositivo. Reemplaza las notas y el lienzo que ves aquí.'}</span>
                  <div><button type="button" className="acc-btn" onClick={() => setAsk(null)}>Cancelar</button><button type="button" className="acc-btn danger" onClick={() => { const k = ask; setAsk(null); run(k, k === 'save' ? onSave : onLoad); }}>{ask === 'save' ? 'Sí, subir' : 'Sí, descargar'}</button></div>
                </div>
              )}
              <button type="button" className="acc-btn" onClick={() => signOut()}><LogOut size={15} /> Cerrar sesión</button>
              <small className="acc-note">Se sincroniza solo. Estos botones son solo para forzarlo.</small>
            </div>
          )}
        </>
      )}
      {login && createPortal(<AuthModal onClose={() => setLogin(false)} />, document.body)}
    </div>
  );
}
