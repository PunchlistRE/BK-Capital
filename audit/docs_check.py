#!/usr/bin/env python3
"""Checks that the project documents (CLAUDE.md, PROJECT_BIBLE.md, ARCHITECTURE.md, DESIGN_SYSTEM.md, DECISIONS.md, PROJECT_STATE.md,
AI_HANDOFF.md) still point at things that exist: every `src/...`, `audit/...`, `docs/...` path named in backticks must exist (a `*` or a
`NNN`-`NNN` range is skipped), and every part number in the ARCHITECTURE.md dependency map (e.g. `139a`, `022`, `242*`) must match a file in src/.
It does not judge whether a document is right; it catches documents that name something that was renamed or deleted.
    python3 audit/docs_check.py      # exit 1 and a list if anything is missing"""
import os, re, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DOCS = ['CLAUDE.md', 'PROJECT_BIBLE.md', 'ARCHITECTURE.md', 'DESIGN_SYSTEM.md', 'DECISIONS.md', 'PROJECT_STATE.md', 'AI_HANDOFF.md']
bad = []
src_files = os.listdir(os.path.join(ROOT, 'src'))
for d in DOCS:
    p = os.path.join(ROOT, d)
    if not os.path.exists(p): bad.append('%s: the document itself is missing' % d); continue
    text = open(p, encoding='utf-8').read()
    for m in re.finditer(r'`((?:src|audit|docs|\.github)/[^`\s]+)`', text):
        path = m.group(1).rstrip('.,;:)')
        if any(c in path for c in '*<>') or re.search(r'\d{3}[a-z]?`?-`?\d{3}', path): continue
        if not os.path.exists(os.path.join(ROOT, path)) and not any(f.startswith(os.path.basename(path)) for f in src_files if path.startswith('src/')):
            bad.append('%s: %s does not exist' % (d, path))
arch = open(os.path.join(ROOT, 'ARCHITECTURE.md'), encoding='utf-8').read()
sec = arch.split('## 2.')[1].split('## 3.')[0]
for m in re.finditer(r'`(\d{3}[a-z]?)\*?`', sec):
    n = m.group(1)
    if not any(f.startswith(n) for f in src_files): bad.append('ARCHITECTURE.md: no part in src/ starts with %s' % n)
print('docs check: %d problem(s)' % len(bad))
for b in bad: print('  ' + b)
sys.exit(1 if bad else 0)
