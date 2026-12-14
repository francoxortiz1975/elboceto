import React, { useState } from 'react';
import { Undo2, Redo2, Home, Pin, FileText, PenLine, EyeOff, Sun, Moon, Monitor, LogIn, LogOut, CloudUpload, CloudDownload, Check, AlertCircle, Ticket, Wallet, Inbox as InboxIcon, Target, ShoppingBasket, Lightbulb } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthModal } from './AuthModal';
import './MobileDayView.css';
import './MobileMenu.css';

// Phone menu: everything that used to be six small buttons in the header (home position, account, cloud save and load) plus Tickets and Finanzas.
export function MobileMenu({ onClose, onGo, hideDone, onToggleHideDone, theme, onTheme, onUndo, onRedo, canPin, onGoHome, onSetHome, onSave, onLoad }) {
  const { user, signOut } = useAuth();
  const [login, setLogin] = useState(false);
  const [confirmPin, setConfirmPin] = useState(false);
  const [save, setSave] = useState('idle'); // idle | busy | ok | error
  const [load, setLoad] = useState('idle');
  const [askLoad, setAskLoad] = useState(false);
  const [askSave, setAskSave] = useState(false);
  const run = async (fn, set) => {
    set('busy');
    try { await fn(); set('ok'); } catch (e) { console.error(e); set('error'); }
    setTimeout(() => set('idle'), 2200);
  };
  const label = (s, idle, busy, ok) => (s === 'busy' ? busy : s === 'ok' ? ok : s === 'error' ? 'No se pudo' : idle);
  const mark = (s) => (s === 'ok' ? <Check size={16} /> : s === 'error' ? <AlertCircle size={16} /> : null);

  if (login) return <AuthModal onClose={() => { setLogin(false); onClose(); }} />;
  return (
    <div className="md-back" onClick={onClose}>
      <div className="md-sheet" role="dialog" aria-modal="true" aria-label="Menú" onClick={(e) => e.stopPropagation()}>
        <div className="md-sheet-head"><h2>Menú</h2><button type="button" className="md-x" aria-label="Cerrar" onClick={onClose}>×</button></div>
        <div className="mm-menu">
          <div className="mm-seg two" role="group" aria-label="Deshacer y rehacer">
            <button type="button" onClick={onUndo}><Undo2 size={16} /> Deshacer</button>
            <button type="button" onClick={onRedo}><Redo2 size={16} /> Rehacer</button>
          </div>

          <div className="mm-sec">Vista</div>
          <button type="button" className="mm-row" role="switch" aria-checked={!!hideDone} onClick={onToggleHideDone}>
            <EyeOff size={20} /><span>Ocultar tareas hechas<small>En Hoy, Tablero, Semana y Mes</small></span>
            <span className={`mm-switch${hideDone ? ' on' : ''}`} aria-hidden="true"><i /></span>
          </button>
          <div className="mm-row mm-static">
            <Sun size={20} /><span>Apariencia<small>Las pantallas oscuras (Áreas, IRIS, Finanzas, School) siguen oscuras</small></span><span />
          </div>
          <div className="mm-seg" role="group" aria-label="Apariencia">
            {[['system', 'Sistema', Monitor], ['light', 'Claro', Sun], ['dark', 'Oscuro', Moon]].map(([k, label, Ic]) => (
              <button key={k} type="button" aria-pressed={theme === k} onClick={() => onTheme(k)}><Ic size={16} /> {label}</button>
            ))}
          </div>

          <div className="mm-sec">Ir a</div>
          <button type="button" className="mm-row" onClick={() => onGo('inbox')}><InboxIcon size={20} /><span>Inbox<small>Lo anotado sin clasificar</small></span><span /></button>
          <button type="button" className="mm-row" onClick={() => onGo('notes')}><FileText size={20} /><span>Notas<small>Tus cuadernos</small></span><span /></button>
          <button type="button" className="mm-row" onClick={() => onGo('board')}><PenLine size={20} /><span>Lienzo<small>La pizarra libre</small></span><span /></button>
          <button type="button" className="mm-row" onClick={() => { window.location.href = '/super'; }}><ShoppingBasket size={20} /><span>Súper<small>La lista para tachar en el Lidl</small></span><span className="mm-end">↗</span></button>
          <button type="button" className="mm-row" onClick={() => { window.location.href = '/objetivos'; }}><Target size={20} /><span>Objetivos<small>Cómo se descompone cada uno</small></span><span className="mm-end">↗</span></button>
          <button type="button" className="mm-row" onClick={() => { window.location.href = '/proyectos'; }}><Lightbulb size={20} /><span>Future projects<small>Tus ideas de desarrollo</small></span><span className="mm-end">↗</span></button>
          <button type="button" className="mm-row" onClick={() => { window.location.href = '/finanzas'; }}><Wallet size={20} /><span>Finanzas</span><span className="mm-end">↗</span></button>
          <button type="button" className="mm-row" onClick={() => { window.location.href = '/medilyft'; }}><Ticket size={20} /><span>MediLyft<small>Sus tickets de desarrollo</small></span><span className="mm-end">↗</span></button>

          {canPin && (
            <>
              <div className="mm-sec">Posición de inicio</div>
              <button type="button" className="mm-row" onClick={() => { onGoHome(); onClose(); }}><Home size={20} /><span>Ir al inicio</span><span /></button>
              {!confirmPin ? (
                <button type="button" className="mm-row" onClick={() => setConfirmPin(true)}><Pin size={20} /><span>Fijar esta posición como inicio</span><span /></button>
              ) : (
                <div className="mm-confirm">
                  <span>¿Fijar la posición actual como tu inicio?</span>
                  <div><button type="button" onClick={() => setConfirmPin(false)}>Cancelar</button><button type="button" className="go" onClick={() => { onSetHome(); onClose(); }}>Fijar</button></div>
                </div>
              )}
            </>
          )}

          <div className="mm-sec">Cuenta</div>
          {!user ? (
            <button type="button" className="mm-row" onClick={() => setLogin(true)}><LogIn size={20} /><span>Iniciar sesión<small>Para guardar y sincronizar tus datos</small></span><span /></button>
          ) : (
            <>
              <div className="mm-who">{user.email}<small>Tus datos se sincronizan automáticamente.</small></div>
              {askSave ? (
                <div className="mm-confirm warn" role="alertdialog" aria-label="Confirmar">
                  <strong>¿Subir a la nube?</strong>
                  <span>Este dispositivo → nube. Las notas y el lienzo de la nube quedan como los de aquí: lo que no esté aquí se borra.</span>
                  <div><button type="button" onClick={() => setAskSave(false)}>Cancelar</button><button type="button" className="danger" onClick={() => { setAskSave(false); run(onSave, setSave); }}>Sí, subir</button></div>
                </div>
              ) : (
                <button type="button" className="mm-row" disabled={save === 'busy'} onClick={() => { setAskLoad(false); setAskSave(true); }}><CloudUpload size={20} /><span>{label(save, 'Subir a la nube', 'Subiendo…', 'Subido')}<small>Este dispositivo → nube</small></span><span className="mm-end">{mark(save)}</span></button>
              )}
              {!askLoad ? (
                <button type="button" className="mm-row" disabled={load === 'busy'} onClick={() => { setAskSave(false); setAskLoad(true); }}><CloudDownload size={20} /><span>{label(load, 'Descargar de la nube', 'Descargando…', 'Descargado')}<small>Nube → este dispositivo</small></span><span className="mm-end">{mark(load)}</span></button>
              ) : (
                <div className="mm-confirm warn" role="alertdialog" aria-label="Confirmar">
                  <strong>¿Descargar de la nube?</strong>
                  <span>Nube → este dispositivo. Reemplaza las notas y el lienzo que ves aquí.</span>
                  <div><button type="button" onClick={() => setAskLoad(false)}>Cancelar</button><button type="button" className="danger" onClick={() => { setAskLoad(false); run(onLoad, setLoad); }}>Sí, descargar</button></div>
                </div>
              )}
              <button type="button" className="mm-row danger" onClick={() => { signOut(); onClose(); }}><LogOut size={20} /><span>Cerrar sesión</span><span /></button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
