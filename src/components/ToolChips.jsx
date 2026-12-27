import React from 'react';

// IRIS and MediLyft as small chips with one number each (Claude and EDF Tempo keep their full cards).
// `inbox` ({ count, onOpen }) adds the Inbox as one more chip; `bare` drops the card and its title (the phone's row of pills).
export function ToolChips({ irisNext, unclosed, tk, inbox, bare = false }) {
  return (
    <section className={bare ? 'tc-bare' : 'mo-w tc'} aria-label="Sistemas">
      {!bare && <h2 className="mo-h">Sistemas</h2>}
      <div className="tc-row">
        {inbox && <button type="button" className="tc-chip" onClick={inbox.onOpen}><b>Inbox</b><span>{inbox.count ? `${inbox.count} sin clasificar` : 'vacío'}</span></button>}
        <a className={`tc-chip${unclosed > 0 ? ' warm' : ''}`} href="/iris"><b>IRIS</b><span>{unclosed > 0 ? `${unclosed} sin cerrar` : irisNext ? ((irisNext.item.dev && irisNext.item.dev.code) || 'siguiente') : 'al día'}</span></a>
        {tk && <a className={`tc-chip${(tk.attentionProjects ?? tk.counts.attention) ? ' warm' : ''}`} href="/medilyft"><b>MediLyft</b><span>{(tk.attentionProjects ?? tk.counts.attention) ? `${(tk.attentionProjects ?? tk.counts.attention)} ${(tk.attentionProjects ?? tk.counts.attention) === 1 ? 'espera' : 'esperan'}` : 'nada espera'}</span></a>}
      </div>
    </section>
  );
}
