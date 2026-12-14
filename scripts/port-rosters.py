# Builds sim/src/teams/fullRosters.ts: each team's full active roster beyond the starters
# E-Football-Two rates (D99), with each team's real kick and punt returners.
#
#   python scripts/port-rosters.py <folder with roster_2026.csv and depth_charts_2026.csv>
#
# Both files are public data published by nflverse, from the GitHub releases of nflverse/nflverse-data:
#   https://github.com/nflverse/nflverse-data/releases/download/rosters/roster_2026.csv
#   https://github.com/nflverse/nflverse-data/releases/download/depth_charts/depth_charts_2026.csv
# The depth charts are snapshots; the latest one per team is used.
#
# The game's 34 roster slots a team stay as they are (E-Football-Two's named, rated starters). This
# script picks the rest of the roster from the team's active players (status ACT), by position up to the
# counts in TARGET, best on the depth chart first. Its list per team, in order:
#   - players for the slots E-Football-Two leaves empty (the third DE and DT, a missing fullback, ...),
#     then reserves, up to TARGET per position (no long snapper: the game has no such position);
#   - the top two kick returners and the top punt returner are always on it (or already a starter).
# A player E-Football-Two puts on any team is never added again (no one plays for two teams).
import csv, json, os, re, sys, unicodedata
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
teams_line = open(os.path.join(ROOT, 'sim/src/teams/nfl.ts'), encoding='utf8').read().split('export const NFL_TEAMS: NflTeam[] = ', 1)[1]
teams = json.loads(teams_line.strip().splitlines()[0])
NFLV = {'LAR': 'LA'}  # game abbreviation -> nflverse

# Players per position on a full roster (52: a 53-man roster less the long snapper). TE counts the
# fullback slot too (E-Football-Two's third tight end plays it).
TARGET = {'QB': 2, 'RB': 3, 'FB': 1, 'WR': 6, 'TE': 3, 'T': 4, 'G': 3, 'C': 2, 'DE': 5, 'DT': 4, 'LB': 7, 'CB': 6, 'S': 4}


def norm(n):
    n = unicodedata.normalize('NFKD', n).encode('ascii', 'ignore').decode().lower()
    n = re.sub(r"[.'\-]", '', n)
    n = re.sub(r'\b(jr|sr|ii|iii|iv|v)\b', '', n)
    return re.sub(r'\s+', ' ', n).strip()


def keys(full, first='', football='', last=''):
    out = {norm(full)}
    if football and last:
        out.add(norm(football + ' ' + last))
    if first and last:
        out.add(norm(first + ' ' + last))
    return out


# Everyone E-Football-Two names, league-wide (game name by key), and each team's slot counts.
efb_name = {}
named = {}
for t in teams:
    ps = [t['qb']] + t['offense'] + t['oline'] + t['defense'] + t['dline']
    for p in ps:
        if p:
            efb_name[norm(p[0])] = p[0]
    wr = [p for p in t['offense'] if p and p[1] == 'WR']
    te = [p for p in t['offense'] if p and p[1] == 'TE']
    rb = [p for p in t['offense'] if p and p[1] == 'RB']
    cb = [p for p in t['defense'] if p and p[1] == 'CB']
    sf = [p for p in t['defense'] if p and p[1] == 'S']
    lb = [p for p in t['defense'] if p and p[1] == 'LB']
    ol = t['oline']
    dl = t['dline']
    named[t['abbr']] = {
        'QB': 1 if t['qb'] else 0, 'WR': min(4, len(wr)), 'TE': min(2, len(te)), 'FB': 1 if len(te) > 2 else 0,
        'RB': min(2, len(rb)), 'T': (1 if ol[0] else 0) + (1 if ol[4] else 0), 'G': (1 if ol[1] else 0) + (1 if ol[3] else 0),
        'C': 1 if ol[2] else 0, 'DE': (1 if dl[0] else 0) + (1 if dl[3] else 0), 'DT': (1 if dl[1] else 0) + (1 if dl[2] else 0),
        'LB': min(4, len(lb)), 'CB': min(4, len(cb)), 'S': min(3, len(sf)),
    }
# The game's slots per position (generic backups fill what E-Football-Two leaves empty).
SLOTS = {'QB': 1, 'WR': 4, 'TE': 2, 'FB': 1, 'RB': 2, 'T': 2, 'G': 2, 'C': 1, 'DE': 3, 'DT': 3, 'LB': 4, 'CB': 4, 'S': 3}

roster = list(csv.DictReader(open(os.path.join(SRC, 'roster_2026.csv'), encoding='utf8')))
by_gsis = {r['gsis_id']: r for r in roster if r['gsis_id']}
by_espn = {r['espn_id']: r for r in roster if r['espn_id']}

latest = {}
charts = []
for x in csv.DictReader(open(os.path.join(SRC, 'depth_charts_2026.csv'), encoding='utf8')):
    if x['dt'] > latest.get(x['team'], ''):
        latest[x['team']] = x['dt']
    charts.append(x)
charts = [x for x in charts if x['dt'] == latest[x['team']]]


def chart_pos(x):
    """A depth-chart entry's game position (None for special teams), by the team's base front."""
    a, grp = x['pos_abb'], x['pos_grp']
    three4 = '3-4' in grp
    if a in ('QB', 'RB', 'FB', 'TE', 'C'):
        return a
    if a in ('LWR', 'RWR', 'SWR', 'WR'):
        return 'WR'
    if a in ('LT', 'RT'):
        return 'T'
    if a in ('LG', 'RG'):
        return 'G'
    if a in ('LDE', 'RDE', 'DE'):
        return 'DT' if three4 else 'DE'
    if a in ('LDT', 'RDT', 'DT', 'NT'):
        return 'DT'
    if a in ('LOLB', 'ROLB'):
        return 'DE'
    if a in ('WLB', 'SLB'):
        return 'DE' if three4 else 'LB'
    if a in ('MLB', 'LILB', 'RILB', 'ILB', 'LB'):
        return 'LB'
    if a in ('LCB', 'RCB', 'NB', 'CB'):
        return 'CB'
    if a in ('SS', 'FS', 'S'):
        return 'S'
    return None


def roster_pos(r, three4):
    d = r['depth_chart_position'] or r['position']
    return {'QB': 'QB', 'RB': 'RB', 'HB': 'RB', 'FB': 'FB', 'WR': 'WR', 'TE': 'TE', 'T': 'T', 'OT': 'T', 'G': 'G', 'OG': 'G',
            'C': 'C', 'OL': 'G', 'DE': 'DT' if three4 else 'DE', 'DT': 'DT', 'NT': 'DT', 'DL': 'DT',
            'OLB': 'DE' if three4 else 'LB', 'ILB': 'LB', 'MLB': 'LB', 'LB': 'LB', 'CB': 'CB', 'DB': 'CB',
            'SS': 'S', 'FS': 'S', 'S': 'S', 'SAF': 'S'}.get(d)


out = {}
for t in teams:
    ab = t['abbr']
    nv = NFLV.get(ab, ab)
    rows = [x for x in charts if x['team'] == nv]
    three4 = any('3-4' in x['pos_grp'] for x in rows)
    cand = {}  # gsis -> dict
    kr, pr = [], []

    def person(x):
        r = by_gsis.get(x['gsis_id']) or by_espn.get(x['espn_id'])
        return r

    for x in rows:
        r = person(x)
        key = x['gsis_id'] or x['espn_id'] or x['player_name']
        nm = x['player_name']
        ks = keys(nm, *(r and (r['first_name'], r['football_name'], r['last_name']) or ()))
        efb = next((efb_name[k] for k in ks if k in efb_name), None)
        rank = int(x['pos_rank'] or 9)
        if x['pos_abb'] == 'KR':
            kr.append((rank, efb or nm))
        if x['pos_abb'] == 'PR':
            pr.append((rank, efb or nm))
        gp = chart_pos(x)
        c = cand.setdefault(key, {'name': nm, 'efb': efb, 'pos': None, 'rank': 99, 'r': r, 'ret': 99})
        if x['pos_abb'] in ('KR', 'PR'):
            c['ret'] = min(c['ret'], rank + (0 if x['pos_abb'] == 'KR' else 1))
        if gp and rank < c['rank']:
            c['pos'], c['rank'] = gp, rank
    # Active players not on the chart.
    for r in roster:
        if r['team'] != nv or r['status'] != 'ACT':
            continue
        key = r['gsis_id'] or r['espn_id']
        if key in cand:
            continue
        ks = keys(r['full_name'], r['first_name'], r['football_name'], r['last_name'])
        efb = next((efb_name[k] for k in ks if k in efb_name), None)
        cand[key] = {'name': r['full_name'], 'efb': efb, 'pos': roster_pos(r, three4), 'rank': 9, 'r': r, 'ret': 99}
    for c in cand.values():
        if c['pos'] is None and c['r'] is not None:
            c['pos'] = roster_pos(c['r'], three4)
    kr = [n for _, n in sorted(kr)][:2]
    pr = [n for _, n in sorted(pr)][:1]
    # Pick: returners first, then by depth rank, then experience.
    pool = [c for c in cand.values() if not c['efb'] and c['pos'] and (c['r'] is None or c['r']['status'] == 'ACT' or c['rank'] < 9)]
    want_ret = set(norm(n) for n in kr + pr)
    pool.sort(key=lambda c: (0 if norm(c['name']) in want_ret else 1, c['rank'], -int((c['r'] or {}).get('years_exp') or 0), c['name']))
    have = dict(named[ab])
    target = dict(TARGET)
    picked = []
    for c in pool:
        p = c['pos']
        # TE and FB share the tight-end count (the FB slot is a third TE when E-Football-Two has one).
        cap_key = p
        cap = target[p] if p not in ('TE', 'FB') else None
        if p in ('TE', 'FB'):
            n = have.get('TE', 0) + have.get('FB', 0)
            ok = n < target['TE'] + target['FB'] or (p == 'FB' and have.get('FB', 0) < 1)
        else:
            ok = have.get(p, 0) < max(cap, SLOTS.get(p, 0))
        if norm(c['name']) in want_ret:
            ok = True
        if not ok:
            continue
        have[p] = have.get(p, 0) + 1
        r = c['r'] or {}
        num = int(r['jersey_number']) if r.get('jersey_number', '').strip().isdigit() else -1
        ht = int(float(r['height'])) if r.get('height') else 0
        wt = int(float(r['weight'])) if r.get('weight') else 0
        picked.append([c['name'], p, num, ht, wt, min(c['rank'], 9)])
    out[ab] = {'players': picked, 'kr': kr, 'pr': pr}
    print(ab, len(picked), 'added;', 'KR', kr, 'PR', pr, file=sys.stderr)

body = ',\n'.join(f'  {ab}: {json.dumps(v, ensure_ascii=False)}' for ab, v in out.items())
open(os.path.join(ROOT, 'sim/src/teams/fullRosters.ts'), 'w', encoding='utf8').write(
    '// GENERATED by scripts/port-rosters.py from nflverse rosters and depth charts (2026 season, depth charts of\n'
    f'// {max(latest.values())[:10]}; source: github.com/nflverse/nflverse-data). Do not edit by hand.\n'
    '//\n'
    '// Each team: the rest of its active roster beyond the starters E-Football-Two rates (D99), and its kick\n'
    '// and punt returners by name. A player is [name, game position, jersey number (-1 unknown), height in,\n'
    '// weight lb, depth-chart rank at his position (1 = starter, 9 = not on the chart)].\n\n'
    'export type RosterEntry = readonly [name: string, pos: string, num: number, heightIn: number, weightLb: number, rank: number]\n'
    'export interface FullRoster { players: RosterEntry[]; kr: string[]; pr: string[] }\n\n'
    'export const FULL_ROSTERS: Record<string, FullRoster> = {\n' + body + ',\n}\n')
