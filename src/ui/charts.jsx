import React from 'react';

// A smooth curve through the points (Catmull-Rom to Bezier).
const smooth = (pts) => {
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
};

// Glowing line with dots and a lit marker on the last point. Colors come from the widget's --a1 / --a2.
export function GlowLine({ values, width = 300, height = 70, label }) {
  const uid = React.useId().replace(/:/g, '');
  const lo = Math.min(...values, 0), hi = Math.max(...values, 1);
  const pts = values.map((v, k) => [8 + k * ((width - 16) / Math.max(1, values.length - 1)), 8 + (1 - (v - lo) / ((hi - lo) || 1)) * (height - 16)]);
  const last = pts[pts.length - 1];
  return (
    <svg className="nx-line" viewBox={`0 0 ${width} ${height}`} width="100%" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <linearGradient id={`${uid}a`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" style={{ stopColor: 'var(--a2)' }} /><stop offset="1" style={{ stopColor: 'var(--a1)' }} /></linearGradient>
        <linearGradient id={`${uid}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: 'var(--a1)', stopOpacity: 0.22 }} /><stop offset="1" style={{ stopColor: 'var(--a1)', stopOpacity: 0 }} /></linearGradient>
      </defs>
      <path d={`${smooth(pts)} L${last[0].toFixed(1)} ${height} L${pts[0][0].toFixed(1)} ${height} Z`} fill={`url(#${uid}b)`} />
      <path className="stroke" d={smooth(pts)} fill="none" stroke={`url(#${uid}a)`} strokeWidth="2.4" strokeLinecap="round" />
      {pts.map((p, i) => <circle key={i} cx={p[0].toFixed(1)} cy={p[1].toFixed(1)} r="3" style={{ fill: 'var(--a1)', opacity: 0.85 }} />)}
      <circle className="orb" cx={last[0].toFixed(1)} cy={last[1].toFixed(1)} r="5.5" style={{ fill: 'var(--nx-strong, #fff)' }} />
    </svg>
  );
}

export function Ring({ frac, size = 108, children }) {
  const uid = React.useId().replace(/:/g, '');
  const r = size / 2 - 7, C = 2 * Math.PI * r, c = size / 2;
  const f = Math.max(0.02, Math.min(1, frac));
  return (
    <div className="nx-ringbox">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs><linearGradient id={uid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" style={{ stopColor: 'var(--a1)' }} /><stop offset="1" style={{ stopColor: 'var(--a2)' }} /></linearGradient></defs>
        <circle cx={c} cy={c} r={r} fill="none" style={{ stroke: 'var(--nx-ring, rgba(255,255,255,.08))' }} strokeWidth="7" />
        <circle className="nx-ring-arc" cx={c} cy={c} r={r} fill="none" stroke={`url(#${uid})`} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(C * f).toFixed(1)} ${C.toFixed(1)}`} transform={`rotate(-90 ${c} ${c})`} />
      </svg>
      <div className="mid">{children}</div>
    </div>
  );
}

// Vertical bars with a label under each and a tooltip over the tallest. data: [{ label, value, text }]
export function MiniBars({ data }) {
  const mx = Math.max(...data.map((d) => d.value), 1);
  const hi = data.findIndex((d) => d.value === mx);
  return (
    <div className="nx-bars" role="img" aria-label={data.map((d) => `${d.label} ${d.text}`).join(', ')}>
      {data.map((d, i) => (
        <div key={d.label + i} className={`b${i === hi ? ' hi' : ''}`}>
          {i === hi && <span className="tip">{d.text}</span>}
          <div className="t"><i style={{ height: `${Math.max(3, Math.round((d.value / mx) * 100))}%` }} /></div>
          <span className="l">{d.label}</span>
        </div>
      ))}
    </div>
  );
}
