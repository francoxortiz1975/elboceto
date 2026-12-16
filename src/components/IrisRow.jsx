import React from 'react';
import { Pause, Play } from 'lucide-react';
import { when } from '../lib/irisLabels';
import { pause, resume, runNow } from '../lib/irisControl';
import './IrisView.css';

export function IrisRow({ run, areaName, act }) {
  const { item, kind } = run;
  const href = item.dev ? `/medilyft/${item.dev.code || item.id}` : '/?view=planner&tab=day';
  const state = kind === 'open' ? ' · por revisar' : kind === 'missed' ? ' · no corrió' : kind === 'paused' ? ' · en pausa' : '';
  const button = (label, Icon, fn, text) => <button type="button" className="ir-btn" aria-label={`${label}: ${item.text}`} title={label} onClick={() => act(fn, text)}><Icon size={16} /></button>;
  return (
    <div className="ir-line">
      <a href={href}>{item.text}<small>{areaName} · {when(item.day, item.at)}{state}</small></a>
      {kind === 'queued' && button('Pausar', Pause, (p) => pause(p, item.id), 'En pausa: no se abre sola.')}
      {kind === 'paused' && button('Reanudar', Play, (p) => resume(p, item.id), 'De vuelta en la cola.')}
      {kind === 'missed' && !item.deploy && button('Correr ahora', Play, (p) => runNow(p, item.id), 'En cola para ahora. Se abre en tu Mac en un minuto.')}
    </div>
  );
}

export function irisGroups(all) {
  const key = (r) => `${r.item.day} ${String(typeof r.item.at === 'number' ? r.item.at : 0).padStart(4, '0')}`;
  const late = (a, b) => key(b).localeCompare(key(a));
  return {
    coming: all.filter((r) => r.kind === 'queued' || r.kind === 'paused').sort((a, b) => (a.kind === b.kind ? key(a).localeCompare(key(b)) : a.kind === 'paused' ? 1 : -1)).slice(0, 8),
    failed: all.filter((r) => r.kind === 'missed').sort(late).slice(0, 5),
    done: all.filter((r) => r.kind === 'ok' || r.kind === 'open').sort(late).slice(0, 6)
  };
}
