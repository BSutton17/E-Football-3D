"""Team logos for the game (D103): rebuilds public/logos/<ABBR>.svg from the npm package nfl-team-logos.

The package ships each logo as a compiled React component. This script reads those files AS TEXT (it
never runs them) and rebuilds the SVG markup from their createElement(tag, attrs, ...children) calls.

    mkdir /tmp/logos && cd /tmp/logos && npm pack nfl-team-logos && tar xzf nfl-team-logos-*.tgz
    for f in package/dist/logos/*.js; do
      b=$(basename $f .js); [ $b = nfl ] && continue
      python3 -I scripts/logos-from-npm.py $f client/public/logos/$(echo $b | tr a-z A-Z).svg
    done

Usage: logos-from-npm.py <in.js> <out.svg>
"""
import re, sys
from xml.sax.saxutils import escape, quoteattr

KEEP = {'viewBox', 'gradientUnits', 'gradientTransform', 'clipPathUnits', 'preserveAspectRatio',
        'patternUnits', 'patternTransform', 'stdDeviation', 'spreadMethod', 'xmlns', 'fx', 'fy'}
SPECIAL = {'xlinkHref': 'xlink:href', 'xmlnsXlink': 'xmlns:xlink', 'xmlSpace': 'xml:space', 'className': 'class'}

def attr_name(k):
    if k in SPECIAL: return SPECIAL[k]
    if k in KEEP: return k
    return re.sub(r'([A-Z])', lambda m: '-' + m.group(1).lower(), k)

class P:
    def __init__(s, t): s.t, s.i = t, 0
    def ws(s):
        while s.i < len(s.t) and s.t[s.i] in ' \t\r\n': s.i += 1
    def peek(s, lit): s.ws(); return s.t.startswith(lit, s.i)
    def eat(s, lit):
        s.ws()
        if not s.t.startswith(lit, s.i): raise ValueError(f'want {lit!r} at {s.i}: {s.t[s.i:s.i+60]!r}')
        s.i += len(lit)
    def string(s):
        s.ws(); q = s.t[s.i]; s.i += 1; out = []
        while s.t[s.i] != q:
            c = s.t[s.i]
            if c == '\\':
                n = s.t[s.i + 1]
                if n == 'u': out.append(chr(int(s.t[s.i+2:s.i+6], 16))); s.i += 6; continue
                out.append({'n': '\n', 't': '\t', 'r': '\r'}.get(n, n)); s.i += 2; continue
            out.append(c); s.i += 1
        s.i += 1
        return ''.join(out)
    def ident(s):
        s.ws(); m = re.compile(r'[A-Za-z_$][\w$.]*').match(s.t, s.i); s.i = m.end(); return m.group(0)
    def value(s):
        s.ws(); c = s.t[s.i]
        if c in '"\'': return s.string()
        if c == '{': return s.obj()
        m = re.compile(r'-?\d*\.?\d+(e-?\d+)?').match(s.t, s.i)
        if m and m.group(0): s.i = m.end(); return m.group(0)
        name = s.ident()
        if name.endswith('createElement'): return s.element()
        if name == '__assign':
            s.eat('('); merged = {}
            while True:
                v = s.value()
                if isinstance(v, dict): merged.update(v)
                if s.peek(','): s.eat(','); continue
                s.eat(')'); return merged
        if name in ('true', 'false'): return name
        return None  # props or another identifier: nothing to keep
    def obj(s):
        s.eat('{'); o = {}
        while not s.peek('}'):
            s.ws()
            k = s.string() if s.t[s.i] in '"\'' else s.ident()
            s.eat(':'); o[k] = s.value()
            if s.peek(','): s.eat(',')
        s.eat('}'); return o
    def element(s):
        s.eat('('); tag = s.string(); attrs = {}; kids = []
        if s.peek(','):
            s.eat(','); a = s.value()
            if isinstance(a, dict): attrs = a
            while s.peek(','):
                s.eat(','); kids.append(s.value())
        s.eat(')')
        return (tag, attrs, kids)

def render(n):
    if n is None: return ''
    if isinstance(n, str): return escape(n)
    tag, attrs, kids = n
    parts = []
    for k, v in attrs.items():
        if v is None: continue
        if isinstance(v, dict): v = ';'.join(f'{attr_name(a)}:{b}' for a, b in v.items() if b is not None)
        parts.append(f' {attr_name(k)}={quoteattr(str(v))}')
    if tag == 'svg' and 'xmlns:xlink' not in ''.join(parts) and 'xlink:' in str(kids):
        parts.append(' xmlns:xlink="http://www.w3.org/1999/xlink"')
    inner = ''.join(render(k) for k in kids)
    return f'<{tag}{"".join(parts)}>{inner}</{tag}>' if inner else f'<{tag}{"".join(parts)}/>'

src = open(sys.argv[1], encoding='utf-8').read()
i = src.index('createElement("svg"')
p = P(src); p.i = i + len('createElement')
svg = render(p.element())
open(sys.argv[2], 'w', encoding='utf-8').write(svg)
