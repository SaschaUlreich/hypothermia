#!/usr/bin/env python3
"""Rebuilds the DEVLOG array in index.html from the git history of main.

Usage: python3 tools/devlog.py [pending-commit-message.txt]
The optional file is the message of the commit about to be made, so that the
release being committed already appears in its own log."""
import json, re, subprocess, sys, pathlib, datetime
ROOT = pathlib.Path(__file__).resolve().parent.parent
HTML = ROOT / 'index.html'
SKIP = re.compile(r'^(co-authored-by|claude-session|version v\d+\.\d+)', re.I)

def vlabel(n):
    # commit count -> label v0.N (v0.99, v0.100, v0.101 ...). The leading 0 stays: 1 is the shipped version (Sascha)
    return 'v0.%d' % n

def parse(body):
    lines = [l.strip() for l in body.strip().split('\n')]
    title = lines[0] if lines else ''
    rest = ' '.join(l for l in lines[1:] if l and not SKIP.match(l))
    items = [x.strip() for x in rest.split(';') if x.strip() and not SKIP.match(x.strip())]
    return title, items

raw = subprocess.check_output(['git', 'log', '--reverse', '--format=%ad%x00%B%x01', '--date=short', 'main'], cwd=ROOT, text=True)
entries = []
for chunk in raw.split('\x01'):
    if not chunk.strip():
        continue
    date, body = chunk.lstrip('\n').split('\x00', 1)
    title, items = parse(body)
    entries.append({'v': vlabel(len(entries) + 1), 'd': date.strip(), 't': title, 'l': items})
if len(sys.argv) > 1:
    title, items = parse(pathlib.Path(sys.argv[1]).read_text(encoding='utf8'))
    entries.append({'v': vlabel(len(entries) + 1), 'd': datetime.date.today().isoformat(), 't': title, 'l': items})
entries.reverse()
js = '/*DEVLOG*/const DEVLOG=' + json.dumps(entries, ensure_ascii=False, separators=(',', ':')) + ';/*/DEVLOG*/'
s = HTML.read_text(encoding='utf8')
if '/*DEVLOG*/' in s:
    s = re.sub(r'/\*DEVLOG\*/.*?/\*/DEVLOG\*/', lambda m: js, s, count=1, flags=re.S)
else:
    s = s.replace("const VER='", js + "\nconst VER='", 1)
HTML.write_text(s, encoding='utf8')
print('DEVLOG entries:', len(entries), 'latest', entries[0]['v'])
