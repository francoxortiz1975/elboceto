#!/usr/bin/env python3
# Claude Code status line for FLDSMDFR. Claude Code pipes a JSON to this script's stdin on every render; for Pro/Max
# accounts it carries `rate_limits` (five_hour / seven_day: used_percentage + resets_at in epoch seconds), but only
# after the first reply of a session. This script
#   1. keeps the last reading in ~/.fldsmdfr/usage.json, which the IRIS launcher uploads to the app (the Inicio
#      widgets read it), because `claude -p /usage` no longer prints the plan limits, and
#   2. prints a short line for the status bar ("5 h 8% · sem 14%").
# It never touches the network. A window missing from the input keeps its previous value while it has not reset.
import json, os, sys, time

DEST = os.path.expanduser('~/.fldsmdfr/usage.json')


def window(rl, key):
    w = (rl or {}).get(key) or {}
    pct, at = w.get('used_percentage'), w.get('resets_at')
    if isinstance(pct, (int, float)) and isinstance(at, (int, float)):
        return {'pct': pct, 'resetsAt': at}
    return None


def previous():
    try:
        with open(DEST) as f:
            return json.load(f)
    except Exception:
        return {}


def main():
    try:
        data = json.load(sys.stdin)
    except Exception:
        data = {}
    rl = data.get('rate_limits') or {}
    now = time.time()
    old = previous()
    out = {}
    for name, key in (('session', 'five_hour'), ('week', 'seven_day')):
        w = window(rl, key)
        if not w:
            keep = old.get(name)
            w = keep if isinstance(keep, dict) and keep.get('resetsAt', 0) > now else None
        out[name] = w
    if rl and (out['session'] or out['week']):
        out['t'] = now
        try:
            os.makedirs(os.path.dirname(DEST), exist_ok=True)
            tmp = DEST + '.tmp'
            with open(tmp, 'w') as f:
                json.dump(out, f)
            os.replace(tmp, DEST)
        except Exception:
            pass
    parts = []
    if out['session']:
        parts.append('5 h %d%%' % round(out['session']['pct']))
    if out['week']:
        parts.append('sem %d%%' % round(out['week']['pct']))
    print(' · '.join(parts))


main()
