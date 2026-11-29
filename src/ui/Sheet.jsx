import React, { useEffect } from 'react';
import { X } from 'lucide-react';

// Bottom sheet for forms. Closes with Escape, the backdrop or the close button.
export function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="nx-back" onClick={onClose}>
      <div className="nx-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="nx-sheet-head">
          <h2>{title}</h2>
          <button type="button" className="nx-iconbtn sm" aria-label="Cerrar" onClick={onClose}><X /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
