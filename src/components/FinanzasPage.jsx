import React, { useState, useEffect } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Palette, Plus, Pencil, Copy } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import { Widget, WidgetProvider } from '../ui/Widget';
import { Sheet } from '../ui/Sheet';
import { Ring, MiniBars } from '../ui/charts';
import { Icon, ICON_NAMES } from '../ui/icons';
import * as Fin from '../lib/finance';
import { SavingsPanel } from './SavingsPanel';
import { CashFlow } from './CashFlow';
import { MonthResults, Waterfall } from './MonthCharts';
import { savingsTotal } from '../lib/savings';
import { isoOf, dayLabel } from '../lib/areaPlan';

const eur = (n) => `${(Math.round(n * 100) / 100).toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`;

// ── forms (each one validates before saving; nothing invalid reaches the plan) ──
export function DeleteButton({ label, warning, onConfirm }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button type="button" className="nx-btn danger" onClick={() => setAsk(true)}>{label}</button>;
  return (
    <div style={{ display: 'grid', gap: 8, width: '100%' }}>
      <p className="nx-err">{warning || '¿Seguro? No se puede deshacer.'}</p>
      <div className="nx-actions"><button type="button" className="nx-btn" onClick={() => setAsk(false)}>Cancelar</button><button type="button" className="nx-btn danger" onClick={onConfirm}>Sí, borrar</button></div>
    </div>
  );
}

function ItemForm({ init, cats, onSave, onDelete }) {
  const [label, setLabel] = useState(init.label || '');
  const [amount, setAmount] = useState(init.amount !== undefined ? String(init.amount).replace('.', ',') : '');
  const [cat, setCat] = useState(init.cat || (cats[0] && cats[0].id) || '');
  const [note, setNote] = useState(init.note || '');
  const [day, setDay] = useState(init.day ? String(init.day) : '');
  const [err, setErr] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!label.trim()) return setErr('Ponle un nombre.');
    if (Number.isNaN(Fin.parseAmount(amount))) return setErr('El importe tiene que ser un número, por ejemplo 12,5.');
    if (day.trim() && !Fin.parseDay(day)) return setErr('El día tiene que estar entre 1 y 31.');
    onSave({ label, amount, cat, note, day });
  };
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
      <label className="nx-field"><span>Nombre</span><input className="nx-input" value={label} onChange={(e) => setLabel(e.target.value)} autoFocus maxLength={60} /></label>
      <label className="nx-field"><span>Importe en euros (un descuento va en negativo)</span><input className="nx-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></label>
      <label className="nx-field"><span>Categoría</span><select className="nx-input" value={cat} onChange={(e) => setCat(e.target.value)}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label className="nx-field"><span>Día del mes en que se paga (opcional)</span><input className="nx-input" type="number" inputMode="numeric" min="1" max="31" value={day} onChange={(e) => setDay(e.target.value)} placeholder="1–31" /></label>
      <label className="nx-field"><span>Nota (opcional)</span><input className="nx-input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} placeholder="por ejemplo 23 usd" /></label>
      {err && <p className="nx-err" role="alert">{err}</p>}
      <div className="nx-actions"><button type="submit" className="nx-btn solid">Guardar</button>{onDelete && <DeleteButton label="Borrar" onConfirm={onDelete} />}</div>
    </form>
  );
}

function CategoryForm({ init, itemCount, onSave, onDelete }) {
  const [name, setName] = useState(init.name || '');
  const [kind, setKind] = useState(init.kind || 'expense');
  const [icon, setIcon] = useState(init.icon || 'wallet');
  const [err, setErr] = useState('');
  const submit = (e) => { e.preventDefault(); if (!name.trim()) return setErr('Ponle un nombre.'); onSave({ name, kind, icon }); };
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
      <label className="nx-field"><span>Nombre</span><input className="nx-input" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={40} /></label>
      <div className="nx-field"><span>Tipo</span><div className="nx-seg"><button type="button" aria-pressed={kind === 'expense'} onClick={() => setKind('expense')}>Gasto</button><button type="button" aria-pressed={kind === 'saving'} onClick={() => setKind('saving')}>Ahorro</button></div></div>
      <div className="nx-field"><span>Icono</span><div className="nx-icons">{ICON_NAMES.map((n) => <button key={n} type="button" aria-pressed={icon === n} aria-label={n} onClick={() => setIcon(n)}><Icon name={n} /></button>)}</div></div>
      {err && <p className="nx-err" role="alert">{err}</p>}
      <div className="nx-actions"><button type="submit" className="nx-btn solid">Guardar</button>{onDelete && <DeleteButton label="Borrar" warning={`Se borra la categoría y ${itemCount} ${itemCount === 1 ? 'línea' : 'líneas'} de todos los meses. No se puede deshacer.`} onConfirm={onDelete} />}</div>
    </form>
  );
}

function IncomeForm({ init, defaultRate, onSave, onDelete }) {
  const [name, setName] = useState(init.name || '');
  const [amount, setAmount] = useState(init.amount !== undefined ? String(init.amount).replace('.', ',') : '');
  const [cur, setCur] = useState(init.cur || 'EUR');
  const [rate, setRate] = useState(init.rate ? String(init.rate).replace('.', ',') : '');
  const [day, setDay] = useState(init.day ? String(init.day) : '');
  const [err, setErr] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!name.trim()) return setErr('Ponle un nombre.');
    if (Number.isNaN(Fin.parseAmount(amount))) return setErr('El importe tiene que ser un número.');
    if (cur !== 'EUR' && rate.trim() && !(Fin.parseAmount(rate) > 0)) return setErr('El cambio tiene que ser un número mayor que cero.');
    if (day.trim() && !Fin.parseDay(day)) return setErr('El día tiene que estar entre 1 y 31.');
    onSave({ name, amount, cur, rate: cur === 'EUR' ? '' : rate, day });
  };
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
      <label className="nx-field"><span>Fuente</span><input className="nx-input" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={40} placeholder="por ejemplo Work" /></label>
      <label className="nx-field"><span>Importe</span><input className="nx-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></label>
      <label className="nx-field"><span>Día del mes en que llega (opcional)</span><input className="nx-input" type="number" inputMode="numeric" min="1" max="31" value={day} onChange={(e) => setDay(e.target.value)} placeholder="1–31" /></label>
      <div className="nx-field"><span>Moneda</span><div className="nx-seg">{Fin.CURRENCIES.map((c) => <button key={c} type="button" aria-pressed={cur === c} onClick={() => setCur(c)}>{c}</button>)}</div></div>
      {cur !== 'EUR' && <label className="nx-field"><span>Cambio a euros solo para esta fuente (vacío usa {String(defaultRate).replace('.', ',')})</span><input className="nx-input" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder={String(defaultRate).replace('.', ',')} /></label>}
      {err && <p className="nx-err" role="alert">{err}</p>}
      <div className="nx-actions"><button type="submit" className="nx-btn solid">Guardar</button>{onDelete && <DeleteButton label="Borrar" onConfirm={onDelete} />}</div>
    </form>
  );
}

function WishForm({ init, onSave, onDelete }) {
  const [name, setName] = useState(init.name || '');
  const [price, setPrice] = useState(init.price !== undefined ? String(init.price).replace('.', ',') : '');
  const [icon, setIcon] = useState(init.icon || 'gift');
  const [err, setErr] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!name.trim()) return setErr('Ponle un nombre.');
    const p = Fin.parseAmount(price);
    if (Number.isNaN(p) || p < 0) return setErr('El precio tiene que ser un número, por ejemplo 85.');
    onSave({ name, price, icon });
  };
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
      <label className="nx-field"><span>¿Qué quieres comprar?</span><input className="nx-input" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={60} /></label>
      <label className="nx-field"><span>Precio en euros</span><input className="nx-input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" /></label>
      <div className="nx-field"><span>Icono</span><div className="nx-icons">{ICON_NAMES.map((n) => <button key={n} type="button" aria-pressed={icon === n} aria-label={n} onClick={() => setIcon(n)}><Icon name={n} /></button>)}</div></div>
      {err && <p className="nx-err" role="alert">{err}</p>}
      <div className="nx-actions"><button type="submit" className="nx-btn solid">Guardar</button>{onDelete && <DeleteButton label="Borrar" onConfirm={onDelete} />}</div>
    </form>
  );
}

function BuyForm({ wish, onSave }) {
  const [price, setPrice] = useState(String(wish.price).replace('.', ','));
  const [date, setDate] = useState(() => isoOf(new Date()));
  const [err, setErr] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const p = Fin.parseAmount(price);
    if (Number.isNaN(p) || p < 0 || !date) return setErr('Pon el precio que pagaste y la fecha.');
    onSave({ price, date });
  };
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
      <label className="nx-field"><span>Lo que pagaste en euros</span><input className="nx-input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} autoFocus /></label>
      <label className="nx-field"><span>Cuándo</span><input className="nx-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      {err && <p className="nx-err" role="alert">{err}</p>}
      <p className="nx-sub">Se anota como gasto de ese mes, en “Compras”. Si lo deshaces, se quita.</p>
      <div className="nx-actions"><button type="submit" className="nx-btn solid">Marcar como comprado</button></div>
    </form>
  );
}

// ── the screen ──
export function FinanzasPage({ plan, onChange }) {
  const [key, setKey] = useState(() => Fin.monthKey());
  const [tab, setTab] = useState('gastos');
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [sheet, setSheet] = useState(null);
  const [edit, setEdit] = useState(false);
  const fin = Fin.financeOf(plan);
  const t = Fin.totals(plan, key);
  const m = Fin.monthOf(plan, key);
  const has = Fin.hasFinance(plan);
  const prev = Fin.prevMonthWithData(plan, key);
  const monthEmpty = !m.items.length && !m.incomes.length;
  const defaultRate = fin.rates.USD || 1;
  const [rateText, setRateText] = useState(String(defaultRate).replace('.', ','));
  useEffect(() => { setRateText(String(defaultRate).replace('.', ',')); }, [defaultRate]);
  const close = () => setSheet(null);
  const apply = (fn) => { onChange(fn); close(); };
  const toggle = (id) => setCollapsed((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const commitRate = () => { const r = Fin.parseAmount(rateText); if (r > 0) onChange((p) => Fin.setRate(p, 'USD', r)); else setRateText(String(defaultRate).replace('.', ',')); };

  const top = (
    <div className="nx-top">
      <a className="nx-iconbtn" href="/" aria-label="Volver al planificador"><ArrowLeft /></a>
      <h1>Finanzas</h1>
      <button type="button" className="nx-iconbtn" aria-pressed={edit} aria-label="Personalizar widgets" title="Personalizar widgets" onClick={() => setEdit((v) => !v)}><Palette /></button>
    </div>
  );

  if (!has) {
    return (
      <WidgetProvider plan={plan} onChange={onChange} edit={false}>
        <div className="nx-root nx-themed"><div className="nx-page">
          {top}
          <Widget id="fin.empty" def="azul" tint name="Empezar">
            <div className="nx-empty">
              <h2>Tus finanzas, a tu manera</h2>
              <p>Crea tus categorías, tus gastos, tus ingresos y tu lista de deseos. Todo se puede cambiar o borrar después.</p>
              <button type="button" className="nx-btn solid block" onClick={() => onChange((p) => Fin.seedFromNote(p, key))}>Cargar mi presupuesto de la nota</button>
              <button type="button" className="nx-btn block" onClick={() => setSheet({ type: 'cat' })}>Empezar desde cero</button>
            </div>
          </Widget>
          {sheet && sheet.type === 'cat' && <Sheet title="Nueva categoría" onClose={close}><CategoryForm init={{}} onSave={(v) => apply((p) => Fin.addCategory(p, v).plan)} /></Sheet>}
        </div></div>
      </WidgetProvider>
    );
  }

  const fit = Fin.wishFit(plan, key);
  const bought = Fin.boughtSummary(plan);
  const editingItem = sheet && sheet.type === 'item' && sheet.id ? m.items.find((i) => i.id === sheet.id) : null;
  const editingCat = sheet && sheet.type === 'cat' && sheet.id ? fin.cats.find((c) => c.id === sheet.id) : null;
  const editingInc = sheet && sheet.type === 'income' && sheet.id ? m.incomes.find((i) => i.id === sheet.id) : null;
  const editingWish = sheet && sheet.type === 'wish' && sheet.id ? fin.wish.find((w) => w.id === sheet.id) : null;

  return (
    <WidgetProvider plan={plan} onChange={onChange} edit={edit}>
      <div className={`nx-root nx-themed${edit ? ' nx-edit' : ''}`}><div className="nx-page">
        {top}
        {edit && <div className="nx-hint" role="status">Toca un widget para cambiarle el color.</div>}
        <div className="nx-month">
          <button type="button" className="nx-iconbtn" aria-label="Mes anterior" onClick={() => setKey(Fin.addMonth(key, -1))}><ChevronLeft /></button>
          <strong>{Fin.monthLabel(key)}</strong>
          <button type="button" className="nx-iconbtn" aria-label="Mes siguiente" onClick={() => setKey(Fin.addMonth(key, 1))}><ChevronRight /></button>
        </div>

        {monthEmpty && (
          <Widget id="fin.vacio" def="plata" name="Mes vacío">
            <div className="nx-empty">
              <h2>Este mes está vacío</h2>
              <p>{prev ? `Parte de ${Fin.monthLabel(prev)} y cambia solo lo que sea distinto, o empieza de cero.` : 'Añade tus gastos e ingresos de este mes.'}</p>
              {prev && <button type="button" className="nx-btn solid block" onClick={() => onChange((p) => Fin.copyMonth(p, prev, key))}><Copy /> Copiar de {Fin.monthLabel(prev)}</button>}
            </div>
          </Widget>
        )}

        <Widget id="fin.cierre.hero" def="verde" tint name="Cómo cierra el mes">
          <div className="nx-head"><span className="nx-title">Cómo cierra {Fin.monthLabel(key)}</span></div>
          <MonthResults plan={plan} month={key} onPick={setKey} />
        </Widget>

        {!monthEmpty && (
          <Widget id="fin.cascada.hero" def="plata" name="A dónde se va">
            <div className="nx-head"><span className="nx-title">A dónde se va</span></div>
            <Waterfall plan={plan} month={key} />
          </Widget>
        )}

        <Widget id="fin.hero" def="azul" tint name="Saldo del mes">
          <div className="nx-eyebrow">{Fin.monthLabel(key)}</div>
          <div className="nx-h1">Te queda <span className={t.left >= 0 ? 'nx-pos' : 'nx-neg'}>{t.left < 0 ? '−' : ''}{eur(Math.abs(t.left))}</span></div>
          <div className="nx-sub" style={{ marginTop: 4 }}>Cómo llega el dinero y cómo va bajando, día a día.</div>
          <CashFlow key={key} plan={plan} month={key} />
        </Widget>

        <div className="nx-row2">
          <Widget id="fin.gastado" def="violeta" tint name="Gastado" style={{ padding: 14 }}>
            <div className="nx-title">Gastado</div>
            <Ring frac={t.pct}><b>{t.income > 0 ? Math.round(t.pct * 100) : '—'}{t.income > 0 && <small>%</small>}</b><div className="nx-sub" style={{ fontSize: '.66rem' }}>{t.income > 0 ? 'de ingresos' : 'sin ingresos'}</div></Ring>
          </Widget>
          <Widget id="fin.resumen" def="plata" name="Ingresos, gastos y ahorro" style={{ padding: 14, display: 'grid', gap: 10, alignContent: 'center' }}>
            <div className="nx-stat"><span>Ingresos</span><b>{eur(t.income)}</b></div>
            <div className="nx-stat"><span>Gastos</span><b>{eur(t.spend)}</b></div>
            <div className="nx-stat"><span>Ahorro</span><b className="nx-pos">{eur(t.saving)}</b></div>
          </Widget>
        </div>

        <Widget id="fin.ahorrado" def="verde" tint name="Ahorro total">
          <div className="nx-head"><span className="nx-title">Ahorro total</span></div>
          <SavingsPanel plan={plan} onChange={onChange} />
        </Widget>

        <div className="nx-seg" role="tablist" aria-label="Qué ver">
          {[['gastos', 'Gastos'], ['ingresos', 'Ingresos'], ['deseos', 'Deseos']].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
        </div>

        {tab === 'gastos' && (
          <Widget id="fin.gastos" def="plata" pad={false} className="nx-list" name="Lista de gastos">
            {t.byCat.map(({ cat, items, total }) => {
              const open = !collapsed.has(cat.id);
              return (
                <div className="nx-cat" key={cat.id}>
                  <div className="nx-catrow">
                    <button type="button" className="nx-rowbtn" aria-expanded={open} onClick={() => toggle(cat.id)}>
                      <span className="nx-ib"><Icon name={cat.icon} /></span>
                      <span className="nx-n">{cat.name}<span className="nx-s">{items.length} {items.length === 1 ? 'línea' : 'líneas'}{cat.kind === 'saving' ? ' · ahorro' : ''}</span></span>
                      <span className="nx-val">{eur(total)}</span>
                    </button>
                    <button type="button" className="nx-iconbtn sm" aria-label={`Editar la categoría ${cat.name}`} onClick={() => setSheet({ type: 'cat', id: cat.id })}><Pencil /></button>
                  </div>
                  {open && (
                    <div className="nx-items">
                      {items.map((i) => (
                        <button type="button" className="nx-item" key={i.id} onClick={() => setSheet({ type: 'item', id: i.id })}>
                          <span>{i.label}{(i.note || i.day) && <span className="nx-s">{[i.day ? `día ${i.day}` : '', i.note].filter(Boolean).join(' · ')}</span>}</span><span className="nx-val">{eur(i.amount)}</span>
                        </button>
                      ))}
                      <button type="button" className="nx-add" onClick={() => setSheet({ type: 'item', cat: cat.id })}><Plus /> Añadir a {cat.name}</button>
                    </div>
                  )}
                </div>
              );
            })}
            <div className="nx-total"><span>Total</span><span className="nx-val">{eur(t.spend)}</span></div>
            <button type="button" className="nx-add" onClick={() => setSheet({ type: 'cat' })}><Plus /> Nueva categoría</button>
          </Widget>
        )}

        {tab === 'ingresos' && (
          <Widget id="fin.ingresos" def="plata" pad={false} className="nx-list" name="Lista de ingresos">
            <div className="nx-rate">
              <label htmlFor="rate-usd">Cambio 1 USD en euros</label>
              <input id="rate-usd" className="nx-input num" inputMode="decimal" value={rateText} onChange={(e) => setRateText(e.target.value)} onBlur={commitRate} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
            </div>
            {m.incomes.map((inc) => (
              <button type="button" className="nx-rowbtn" key={inc.id} onClick={() => setSheet({ type: 'income', id: inc.id })}>
                <span className="nx-ib"><Icon name="briefcase" /></span>
                <span className="nx-n">{inc.name}<span className="nx-s">{inc.day ? `día ${inc.day} · ` : ''}{inc.cur === 'EUR' ? 'en euros' : `${eur(inc.amount).replace('€', inc.cur)} · cambio ${String(Fin.rateFor(plan, inc)).replace('.', ',')}${inc.rate ? ' (propio)' : ''}`}</span></span>
                <span className="nx-val">{eur(Fin.incomeEur(plan, inc))}</span>
              </button>
            ))}
            <button type="button" className="nx-add" onClick={() => setSheet({ type: 'income' })}><Plus /> Añadir ingreso</button>
            <div className="nx-total"><span>Total en euros</span><span className="nx-val">{eur(t.income)}</span></div>
          </Widget>
        )}

        {tab === 'deseos' && (
          <>
            <Widget id="fin.deseos" def="plata" pad={false} className="nx-list" name="Lista de deseos">
              {fit.map(({ wish, ok, missing }, i) => (
                <div className="nx-wish pend" key={wish.id}>
                  <span className="nx-ib"><Icon name={wish.icon} /></span>
                  <button type="button" className="nx-linkbtn" onClick={() => setSheet({ type: 'wish', id: wish.id })}>{wish.name}<span className="nx-s">{eur(wish.price)}</span></button>
                  <span className={`nx-chip ${ok ? 'nx-pos' : 'nx-warn'}`}>{ok ? 'Alcanza' : `Falta ${eur(missing)}`}</span>
                  <button type="button" className="nx-btn" aria-label={`Marcar ${wish.name} como comprado`} onClick={() => setSheet({ type: 'buy', id: wish.id })}>Comprado</button>
                  <span className="mv">
                    <button type="button" aria-label={`Subir ${wish.name}`} disabled={i === 0} onClick={() => onChange((p) => Fin.moveWish(p, wish.id, -1))}>▲</button>
                    <button type="button" aria-label={`Bajar ${wish.name}`} disabled={i === fit.length - 1} onClick={() => onChange((p) => Fin.moveWish(p, wish.id, 1))}>▼</button>
                  </span>
                </div>
              ))}
              <button type="button" className="nx-add" onClick={() => setSheet({ type: 'wish' })}><Plus /> Añadir un deseo</button>
            </Widget>
            {bought.list.length > 0 && (
              <Widget id="fin.comprados" def="verde" tint name="Comprados">
                <div className="nx-head"><span className="nx-title">Comprados · {bought.list.length}</span><span className="nx-more">{eur(bought.total)}</span></div>
                <div className="nx-sub">En promedio {eur(bought.average)}{bought.diff === 0 ? '' : bought.diff > 0 ? ` · pagaste ${eur(bought.diff)} más de lo previsto` : ` · te ahorraste ${eur(-bought.diff)} sobre lo previsto`}{savingsTotal(plan) ? ` · ahorro total ${eur(savingsTotal(plan))}` : ''}</div>
                {bought.months.length > 1 && <MiniBars data={bought.months.slice(-6).map((x) => ({ label: Fin.monthLabel(x.key).slice(0, 3), value: x.value, text: eur(x.value) }))} />}
                {bought.list.map((w) => (
                  <div className="nx-wish got" key={w.id}>
                    <span className="nx-ib"><Icon name={w.icon} /></span>
                    <span className="nx-linkbtn">{w.name}<span className="nx-s">{dayLabel(w.bought.date)}{w.bought.price !== w.price ? ` · previsto ${eur(w.price)}` : ''}</span></span>
                    <span className="nx-val">{eur(w.bought.price)}</span>
                    <button type="button" className="nx-btn" aria-label={`Devolver ${w.name} a deseos`} onClick={() => onChange((p) => Fin.unbuyWish(p, w.id))}>Deshacer</button>
                  </div>
                ))}
              </Widget>
            )}
            <div className="nx-note">Se compra en orden de prioridad hasta que se acaba lo que queda del mes: {eur(Math.max(t.left, 0))}. Si algo no alcanza, se sigue con lo siguiente.</div>
          </>
        )}

        {sheet && sheet.type === 'item' && (
          <Sheet title={editingItem ? 'Editar gasto' : 'Nuevo gasto'} onClose={close}>
            <ItemForm init={editingItem || { cat: sheet.cat }} cats={fin.cats}
              onSave={(v) => apply((p) => (editingItem ? Fin.editItem(p, key, editingItem.id, v) : Fin.addItem(p, key, v).plan))}
              onDelete={editingItem ? () => apply((p) => Fin.deleteItem(p, key, editingItem.id)) : null} />
          </Sheet>
        )}
        {sheet && sheet.type === 'cat' && (
          <Sheet title={editingCat ? 'Editar categoría' : 'Nueva categoría'} onClose={close}>
            <CategoryForm init={editingCat || {}} itemCount={editingCat ? Fin.categoryItemCount(plan, editingCat.id) : 0}
              onSave={(v) => apply((p) => (editingCat ? Fin.editCategory(p, editingCat.id, v) : Fin.addCategory(p, v).plan))}
              onDelete={editingCat ? () => apply((p) => Fin.deleteCategory(p, editingCat.id)) : null} />
          </Sheet>
        )}
        {sheet && sheet.type === 'income' && (
          <Sheet title={editingInc ? 'Editar ingreso' : 'Nuevo ingreso'} onClose={close}>
            <IncomeForm init={editingInc || {}} defaultRate={defaultRate}
              onSave={(v) => apply((p) => (editingInc ? Fin.editIncome(p, key, editingInc.id, v) : Fin.addIncome(p, key, v).plan))}
              onDelete={editingInc ? () => apply((p) => Fin.deleteIncome(p, key, editingInc.id)) : null} />
          </Sheet>
        )}
        {sheet && sheet.type === 'buy' && fin.wish.some((w) => w.id === sheet.id) && (
          <Sheet title={`Comprado: ${fin.wish.find((w) => w.id === sheet.id).name}`} onClose={close}>
            <BuyForm wish={fin.wish.find((w) => w.id === sheet.id)} onSave={(v) => apply((p) => Fin.buyWish(p, sheet.id, v))} />
          </Sheet>
        )}
        {sheet && sheet.type === 'wish' && (
          <Sheet title={editingWish ? 'Editar deseo' : 'Nuevo deseo'} onClose={close}>
            <WishForm init={editingWish || {}}
              onSave={(v) => apply((p) => (editingWish ? Fin.editWish(p, editingWish.id, v) : Fin.addWish(p, v).plan))}
              onDelete={editingWish ? () => apply((p) => Fin.deleteWish(p, editingWish.id)) : null} />
          </Sheet>
        )}
      </div></div>
    </WidgetProvider>
  );
}
