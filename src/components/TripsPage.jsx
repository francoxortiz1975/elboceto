// /viajes: the weekends to travel, the trains with a free MAX JEUNE seat (best first), and what is booked and confirmed.
import React, { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, Check, Play } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './Mando.css';
import './GoalPages.css';
import './TripsPage.css';
import { isoOf, dayLabel, addDays } from '../lib/areaPlan';
import * as T from '../lib/trips';

export function TripsPage({ plan, onChange }) {
  const today = isoOf(new Date());
  const trips = T.tripsOf(plan);
  const [seats, setSeats] = useState(undefined); // undefined: asking; null: SNCF could not be read
  const [open, setOpen] = useState({});
  const [hand, setHand] = useState(null); // { fri, leg, date, time }: a booking typed in by hand
  // opening the page once tells the Mac to start watching for seats
  useEffect(() => { if (!plan.trips) onChange((p) => (p.trips ? p : { ...p, trips: { booked: [] } })); }, [!plan.trips]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { T.fetchSeats(trips).then(setSeats).catch(() => setSeats(null)); }, [trips.from, trips.to]); // eslint-disable-line react-hooks/exhaustive-deps

  const nowButton = (fri, key, text) => {
    const mine = trips.now && trips.now.weekend === fri && trips.now.leg === key && Date.now() - trips.now.at < 180000;
    const waiting = mine && !trips.now.none;
    return (
      <>
        <button type="button" className="mo-btn" disabled={waiting} onClick={() => onChange((p) => T.askNow(p, fri, key))}><Play size={13} /> {waiting ? 'Pedido a tu Mac…' : text}</button>
        {mine && trips.now.none && <span className="mo-mu">Tu Mac buscó: sin plaza en tu horario.</span>}
      </>
    );
  };
  const leg = (fri, key, label) => {
    const b = T.bookedLeg(trips, fri, key);
    const k = `${fri}_${key}`;
    if (b && b.planned) {
      return (
        <div className="tp-leg booked">
          <div className="tp-line"><b>{label}</b><span>{dayLabel(b.date)} · {b.time}</span><em className="warn">{b.tries ? `Encontrado · Claude intentando (${b.tries} de ${T.TRIES})` : 'Encontrado, sin reservar'}</em></div>
          <div className="tp-acts">
            {nowButton(fri, key, 'Reservar ahora con Claude')}
            <a className="mo-btn go" href={T.BOOK_URL} target="_blank" rel="noopener noreferrer">Reservar en SNCF <ExternalLink size={14} /></a>
            <button type="button" className="mo-btn" onClick={() => onChange((p) => T.book(p, fri, key, b, today))}><Check size={14} /> Lo reservé</button>
            <button type="button" className="tp-link" onClick={() => onChange((p) => T.unbook(p, b.id))}>Quitar</button>
          </div>
        </div>
      );
    }
    if (b) {
      const canConfirm = today >= addDays(b.date, -2);
      return (
        <div className="tp-leg booked">
          <div className="tp-line"><b>{label}</b><span>{dayLabel(b.date)} · {b.time}</span><em className={b.confirmed ? 'ok' : 'warn'}>{b.confirmed ? 'Confirmado' : 'Comprado, sin confirmar'}</em></div>
          {!b.confirmed && <p className="mo-mu">Se confirma desde el {dayLabel(addDays(b.date, -2))} hasta las 17:00 del {dayLabel(addDays(b.date, -1))}.</p>}
          <div className="tp-acts">
            {!b.confirmed && canConfirm && nowButton(fri, key, 'Confirmar ahora con Claude')}
            {!b.confirmed && canConfirm && <a className="mo-btn go" href={T.CONFIRM_URL} target="_blank" rel="noopener noreferrer">Confirmar en SNCF <ExternalLink size={14} /></a>}
            {!b.confirmed && canConfirm && <button type="button" className="mo-btn" onClick={() => onChange((p) => T.confirmLeg(p, b.id))}><Check size={14} /> Ya confirmé</button>}
            <button type="button" className="tp-link" onClick={() => onChange((p) => T.unbook(p, b.id))}>Quitar</button>
          </div>
        </div>
      );
    }
    const own = T.weekendPlan(trips, fri);
    const list = seats ? T.options(key, fri, seats, own.hours) : [];
    const early = today < T.opensOn(fri);
    const shown = open[k] ? list : list.slice(0, 3);
    return (
      <div className="tp-leg">
        <div className="tp-line"><b>{label}</b><span className="mo-mu">{early ? `aún no abre: se busca desde el ${dayLabel(T.opensOn(fri))}` : seats === undefined ? 'buscando…' : seats === null ? 'no pude leer SNCF' : list.length ? `${list.length} con plaza` : own.off ? 'sin plaza por ahora' : 'buscando cada día a las 7:30'}</span></div>
        {!early && <div className="tp-acts">{nowButton(fri, key, 'Buscar ahora')}</div>}
        {shown.map((t, i) => (
          <div key={`${t.date}${t.time}${t.train}`} className="tp-train">
            <span>{dayLabel(t.date)} · <b>{t.time}</b> <small className="mo-mu">llega {t.arrive}</small>{i === 0 && <small className="tp-best">mejor</small>}</span>
            <span className="tp-acts">
              <button type="button" className="tp-link" onClick={() => onChange((p) => T.book(p, fri, key, t, today, true))}>Planificar</button>
              <button type="button" className="mo-btn" onClick={() => onChange((p) => T.book(p, fri, key, t, today))}>Lo reservé</button>
            </span>
          </div>
        ))}
        {list.length > 3 && <button type="button" className="tp-link" onClick={() => setOpen((o) => ({ ...o, [k]: !o[k] }))}>{open[k] ? 'Ver menos' : `Ver los ${list.length}`}</button>}
        {hand && hand.k === k ? (
          <form className="tp-hand" onSubmit={(e) => { e.preventDefault(); if (hand.date && hand.time) { onChange((p) => T.book(p, fri, key, hand, today)); setHand(null); } }}>
            <select className="mo-in" value={hand.date} onChange={(e) => setHand({ ...hand, date: e.target.value })} aria-label="Día">{T.daysOf(fri)[key].map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}</select>
            <input className="mo-in" type="time" value={hand.time} onChange={(e) => setHand({ ...hand, time: e.target.value })} aria-label="Hora" />
            <button type="submit" className="mo-btn go" disabled={!hand.time}>Guardar</button>
          </form>
        ) : <button type="button" className="tp-link" onClick={() => setHand({ k, date: T.daysOf(fri)[key][0], time: '' })}>Anotar uno que ya compré</button>}
      </div>
    );
  };

  // this weekend: whether the Mac searches and books it, and the hours that work for it
  const runs = (fri) => {
    const w = T.weekendPlan(trips, fri);
    return (
      <div className="tp-runs">
        <label><input type="checkbox" checked={!w.off} onChange={(e) => onChange((p) => T.setWeekend(p, fri, { off: !e.target.checked }))} /> Buscar, reservar y confirmar solo</label>
        {!w.off && (
          <details>
            <summary>Horarios de este finde</summary>
            {hourInputs(w.hours, (k, v) => onChange((p) => T.setWeekend(p, fri, { hours: { ...((T.tripsOf(p).plans || {})[fri] || {}).hours, [k]: v } })))}
          </details>
        )}
      </div>
    );
  };
  function hourInputs(hours, set) {
    return [['Ida', 'outFrom', 'viernes desde', 'outTo', 'sábado hasta'], ['Vuelta', 'backFrom', 'domingo desde', 'backTo', 'hasta']].map(([name, a, la, b, lb]) => (
      <div key={name} className="tp-hand">
        <b>{name}</b>
        {[[a, la], [b, lb]].map(([k, text]) => <label key={k}>{text} <input className="mo-in" type="time" value={hours[k]} onChange={(e) => { if (e.target.value) set(k, e.target.value); }} /></label>)}
      </div>
    ));
  }

  return (
    <div className="nx-root mo-root nx-themed"><div className="mo-hud mo-iris tp">
      <header className="mo-top"><a className="gp-back" href="/inicio"><ArrowLeft size={15} /> Inicio</a><h1>Viajes</h1><span className="mo-mu">{trips.fromName} ⇄ {trips.toName}</span></header>
      <p className="mo-mu tp-note">Trenes directos con plaza MAX Jeune según los datos públicos de SNCF (se actualizan más o menos una vez al día). Reservas tú en SNCF y aquí lo marcas.</p>
      <a className="mo-btn go tp-book" href={T.BOOK_URL} target="_blank" rel="noopener noreferrer">Reservar en SNCF <ExternalLink size={14} /></a>
      <section className="mo-w tp-hours">
        <h2 className="mo-h">Mis horarios</h2>
        {hourInputs(trips.hours, (k, v) => onChange((p) => ({ ...p, trips: { ...(p.trips || {}), hours: { ...T.tripsOf(p).hours, [k]: v } } })))}
      </section>
      {T.weekends(trips, today).map((fri) => (
        <section key={fri} className="mo-w">
          <h2 className="mo-h">Finde del {dayLabel(fri)}</h2>
          {leg(fri, 'out', 'Ida')}
          {leg(fri, 'back', 'Vuelta')}
          {runs(fri)}
        </section>
      ))}
    </div></div>
  );
}
