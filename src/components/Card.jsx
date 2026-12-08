import React from 'react';
import { ArrowUpRight } from 'lucide-react';

// A widget that leads somewhere: the whole card is clickable and its title is a real link (keyboard, middle click).
// Checkboxes, inputs and buttons inside keep doing their own thing.
export function Card({ href, external, onOpen, title, className = '', children }) {
  const link = external ? { target: '_blank', rel: 'noopener noreferrer' } : {};
  const open = (e) => {
    if (e.target.closest('a, button, input, select, textarea, label, form') || String(window.getSelection())) return;
    if (onOpen) onOpen(); else if (external) window.open(href, '_blank', 'noopener,noreferrer'); else window.location.assign(href);
  };
  return (
    <section className={`mo-w mo-click ${className}`.trim()} onClick={open}>
      <a className="mo-cardhead" href={href} {...link} onClick={onOpen ? (e) => { e.preventDefault(); onOpen(); } : undefined}>
        <h2 className="mo-h">{title}</h2>
        <ArrowUpRight size={15} aria-hidden="true" />
      </a>
      {children}
    </section>
  );
}
