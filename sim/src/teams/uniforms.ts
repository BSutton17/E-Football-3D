// D84: every team's real uniform sets (colors only; logos are allowed since D103, none on the kit yet), read from the uniform sheets the user
// supplied (Stadium Photos/<team>/, Wikipedia-style uniform images). One row per set:
// [label, helmet, facemask, jersey, numbers, sleeve stripe, pants, pants stripe, socks].
// The first set is the one a team wears at home by default.

export interface Uniform {
  id: string
  label: string
  helmet: string
  mask: string
  jersey: string
  numbers: string
  sleeve: string
  pants: string
  stripe: string
  socks: string
}

type Row = readonly [label: string, helmet: string, mask: string, jersey: string, numbers: string, sleeve: string, pants: string, stripe: string, socks: string]

const ROWS: Record<string, readonly Row[]> = {
  BUF: [
    ['Home', '#ffffff', '#ffffff', '#00338D', '#ffffff', '#C60C30', '#ffffff', '#C60C30', '#00338D'],
    ['Home (Red Helmet)', '#C60C30', '#ffffff', '#00338D', '#ffffff', '#C60C30', '#ffffff', '#C60C30', '#C60C30'],
    ['Away', '#ffffff', '#ffffff', '#ffffff', '#00338D', '#00338D', '#00338D', '#C60C30', '#ffffff'],
    ['Rivalries', '#ffffff', '#ffffff', '#ffffff', '#B0B7BC', '#B0B7BC', '#ffffff', '#ffffff', '#ffffff'],
    ['Alternate', '#ffffff', '#ffffff', '#C60C30', '#ffffff', '#00338D', '#ffffff', '#00338D', '#C60C30'],
    ['Alternate (Gray)', '#00338D', '#00338D', '#8E9093', '#00338D', '#8E9093', '#8E9093', '#8E9093', '#00338D'],
  ],
  MIA: [
    ['Home', '#ffffff', '#8a8d8f', '#008E97', '#ffffff', '#FC4C02', '#ffffff', '#FC4C02', '#008E97'],
    ['Away', '#ffffff', '#8a8d8f', '#ffffff', '#008E97', '#FC4C02', '#008E97', '#FC4C02', '#008E97'],
    ['Rivalries', '#101820', '#101820', '#101820', '#008E97', '#008E97', '#101820', '#008E97', '#101820'],
    ['Throwback', '#ffffff', '#8a8d8f', '#008E97', '#ffffff', '#FC4C02', '#ffffff', '#FC4C02', '#ffffff'],
    ['Throwback White', '#ffffff', '#8a8d8f', '#ffffff', '#008E97', '#008E97', '#ffffff', '#FC4C02', '#ffffff'],
  ],
  NE: [
    ['Home', '#B0B7BC', '#C60C30', '#002244', '#ffffff', '#C60C30', '#B0B7BC', '#C60C30', '#002244'],
    ['Away', '#B0B7BC', '#C60C30', '#ffffff', '#002244', '#C60C30', '#B0B7BC', '#002244', '#ffffff'],
    ['Rivalries', '#ffffff', '#9a9a9a', '#4f6178', '#ffffff', '#002244', '#ffffff', '#002244', '#4f6178'],
    ['Throwback', '#ffffff', '#ffffff', '#D50A0A', '#ffffff', '#ffffff', '#ffffff', '#D50A0A', '#ffffff'],
  ],
  NYJ: [
    ['Color', '#125740', '#e8e8e8', '#125740', '#ffffff', '#ffffff', '#125740', '#ffffff', '#125740'],
    ['White', '#ffffff', '#ffffff', '#ffffff', '#125740', '#125740', '#ffffff', '#125740', '#ffffff'],
    ['Alt', '#000000', '#125740', '#000000', '#ffffff', '#125740', '#000000', '#125740', '#000000'],
    ['Throwback', '#ffffff', '#ffffff', '#ffffff', '#125740', '#125740', '#ffffff', '#125740', '#ffffff'],
    ['Rivalry', '#1c1c1c', '#1c1c1c', '#2f3430', '#c8c8c8', '#9a9a9a', '#2f3430', '#9a9a9a', '#1c1c1c'],
  ],
  BAL: [
    ['Color', '#101010', '#101010', '#241773', '#ffffff', '#101010', '#ffffff', '#241773', '#ffffff'],
    ['White', '#101010', '#101010', '#ffffff', '#241773', '#241773', '#241773', '#101010', '#ffffff'],
    ['Alt', '#241773', '#9E7C0C', '#241773', '#C7A43A', '#241773', '#241773', '#C7A43A', '#241773'],
    ['Alt 2', '#2a2a2a', '#101010', '#101010', '#ffffff', '#241773', '#101010', '#241773', '#101010'],
  ],
  CIN: [
    ['Color', '#FB4F14', '#101010', '#101010', '#ffffff', '#FB4F14', '#ffffff', '#FB4F14', '#FB4F14'],
    ['White', '#FB4F14', '#101010', '#ffffff', '#101010', '#101010', '#101010', '#FB4F14', '#ffffff'],
    ['Alt', '#FB4F14', '#101010', '#FB4F14', '#ffffff', '#101010', '#FB4F14', '#101010', '#101010'],
    ['Alt 2 (White Bengal)', '#ffffff', '#101010', '#ffffff', '#101010', '#101010', '#ffffff', '#101010', '#ffffff'],
  ],
  CLE: [
    ['Home', '#FF3C00', '#d8d8d8', '#311D00', '#ffffff', '#FF3C00', '#FF3C00', '#311D00', '#ffffff'],
    ['Away', '#FF3C00', '#d8d8d8', '#ffffff', '#311D00', '#311D00', '#FF3C00', '#311D00', '#ffffff'],
    ['Alternate', '#311D00', '#311D00', '#311D00', '#FF3C00', '#311D00', '#311D00', '#311D00', '#311D00'],
    ['Throwback', '#ffffff', '#311D00', '#ffffff', '#311D00', '#FF3C00', '#ffffff', '#FF3C00', '#ffffff'],
  ],
  PIT: [
    ['Home', '#101820', '#101820', '#101820', '#ffffff', '#FFB612', '#FFB612', '#101820', '#101820'],
    ['Away', '#101820', '#101820', '#ffffff', '#101820', '#FFB612', '#FFB612', '#101820', '#101820'],
    ['Alternate', '#101820', '#101820', '#101820', '#FFB612', '#FFB612', '#101820', '#FFB612', '#101820'],
    ['Throwback', '#FFB612', '#9a9a9a', '#FFB612', '#ffffff', '#101820', '#C8B480', '#C8B480', '#FFB612'],
  ],
  HOU: [
    ['Color', '#03202F', '#03202F', '#03202F', '#ffffff', '#A71930', '#ffffff', '#A71930', '#03202F'],
    ['White', '#03202F', '#03202F', '#ffffff', '#03202F', '#03202F', '#03202F', '#A71930', '#ffffff'],
    ['Alt', '#E31837', '#03202F', '#E31837', '#03202F', '#03202F', '#E31837', '#03202F', '#E31837'],
    ['Alt 2', '#03202F', '#03202F', '#03202F', '#E31837', '#E31837', '#03202F', '#2D8FD5', '#03202F'],
    ['Rivalry', '#ffffff', '#2D8FD5', '#ffffff', '#2D8FD5', '#E31837', '#ffffff', '#E31837', '#ffffff'],
  ],
  IND: [
    ['Color', '#ffffff', '#ffffff', '#002C5F', '#ffffff', '#ffffff', '#ffffff', '#002C5F', '#002C5F'],
    ['White', '#ffffff', '#ffffff', '#ffffff', '#002C5F', '#002C5F', '#ffffff', '#002C5F', '#ffffff'],
    ['Alt', '#101010', '#101010', '#002C5F', '#ffffff', '#101010', '#002C5F', '#ffffff', '#002C5F'],
    ['Rivalry', '#002C5F', '#101010', '#4a4a4a', '#002C5F', '#002C5F', '#4a4a4a', '#002C5F', '#4a4a4a'],
  ],
  JAX: [
    ['Color', '#101820', '#101820', '#006778', '#ffffff', '#101820', '#ffffff', '#006778', '#006778'],
    ['White', '#101820', '#101820', '#ffffff', '#101820', '#101820', '#006778', '#006778', '#101820'],
    ['Alt', '#ffffff', '#101820', '#101820', '#ffffff', '#006778', '#101820', '#101820', '#101820'],
    ['Throwback', '#101820', '#101820', '#006778', '#ffffff', '#9F792C', '#ffffff', '#9F792C', '#101820'],
    ['Rivalry', '#006778', '#9F792C', '#EDE3CE', '#101820', '#006778', '#1a1a1a', '#006778', '#EDE3CE'],
  ],
  TEN: [
    ['Color', '#ffffff', '#ffffff', '#4B92DB', '#ffffff', '#C8102E', '#ffffff', '#C8102E', '#4B92DB'],
    ['White', '#ffffff', '#ffffff', '#ffffff', '#4B92DB', '#4B92DB', '#4B92DB', '#C8102E', '#ffffff'],
    ['Rivalry', '#4B92DB', '#0C2340', '#0C2340', '#4B92DB', '#4B92DB', '#0C2340', '#4B92DB', '#4B92DB'],
  ],
  DEN: [
    ['Home', '#0A2343', '#0A2343', '#FB4F14', '#ffffff', '#0A2343', '#ffffff', '#0A2343', '#FB4F14'],
    ['Away', '#0A2343', '#0A2343', '#ffffff', '#0A2343', '#FB4F14', '#FB4F14', '#0A2343', '#ffffff'],
    ['Alternate', '#ffffff', '#ffffff', '#0A2343', '#ffffff', '#FB4F14', '#0A2343', '#FB4F14', '#0A2343'],
    ['Throwback', '#1F4BD0', '#ffffff', '#FB4F14', '#ffffff', '#1F4BD0', '#ffffff', '#1F4BD0', '#ffffff'],
  ],
  KC: [
    ['Home', '#E31837', '#ffffff', '#E31837', '#ffffff', '#FFB81C', '#ffffff', '#FFB81C', '#E31837'],
    ['Road', '#E31837', '#ffffff', '#ffffff', '#E31837', '#FFB81C', '#E31837', '#FFB81C', '#ffffff'],
    ['All Red', '#E31837', '#ffffff', '#E31837', '#ffffff', '#FFB81C', '#E31837', '#FFB81C', '#E31837'],
    ['All White', '#E31837', '#ffffff', '#ffffff', '#E31837', '#FFB81C', '#ffffff', '#FFB81C', '#ffffff'],
  ],
  LV: [
    ['Color', '#A5ACAF', '#A5ACAF', '#101010', '#A5ACAF', '#101010', '#C4C8CB', '#101010', '#101010'],
    ['White', '#A5ACAF', '#A5ACAF', '#ffffff', '#101010', '#ffffff', '#C4C8CB', '#101010', '#101010'],
    ['Alt', '#A5ACAF', '#A5ACAF', '#ffffff', '#A5ACAF', '#ffffff', '#C4C8CB', '#101010', '#101010'],
  ],
  LAC: [
    ['Home', '#ffffff', '#FFC20E', '#0080C6', '#ffffff', '#FFC20E', '#ffffff', '#FFC20E', '#0080C6'],
    ['Away', '#ffffff', '#FFC20E', '#ffffff', '#0080C6', '#FFC20E', '#0080C6', '#FFC20E', '#ffffff'],
    ['Alternate', '#ffffff', '#FFC20E', '#FFC20E', '#ffffff', '#ffffff', '#FFC20E', '#ffffff', '#FFC20E'],
    ['Modern Throwback', '#0C2340', '#0C2340', '#0C2340', '#ffffff', '#ffffff', '#0C2340', '#FFC20E', '#0C2340'],
  ],
  DAL: [
    ['Home', '#B0B7BC', '#9a9fa3', '#ffffff', '#003594', '#003594', '#C9D3D5', '#003594', '#003594'],
    ['Away', '#B0B7BC', '#9a9fa3', '#041E42', '#ffffff', '#ffffff', '#C4C4C4', '#041E42', '#041E42'],
    ['Alternate', '#ffffff', '#9a9fa3', '#ffffff', '#041E42', '#041E42', '#ffffff', '#041E42', '#ffffff'],
    ['Throwback', '#ffffff', '#9a9fa3', '#041E42', '#ffffff', '#ffffff', '#ffffff', '#041E42', '#ffffff'],
  ],
  NYG: [
    ['Home', '#0B2265', '#9a9a9a', '#0B2265', '#ffffff', '#0B2265', '#ffffff', '#A71930', '#0B2265'],
    ['Away', '#0B2265', '#9a9a9a', '#ffffff', '#A71930', '#A71930', '#ffffff', '#A71930', '#A71930'],
    ['Alternate', '#0B2265', '#9a9a9a', '#ffffff', '#1B4FC4', '#1B4FC4', '#ffffff', '#1B4FC4', '#ffffff'],
    ['Throwback', '#0B2265', '#9a9a9a', '#1B4FC4', '#ffffff', '#A71930', '#ffffff', '#A71930', '#1B4FC4'],
  ],
  PHI: [
    ['Color', '#004C54', '#101010', '#004C54', '#ffffff', '#101010', '#ffffff', '#101010', '#ffffff'],
    ['White', '#004C54', '#101010', '#ffffff', '#004C54', '#101010', '#004C54', '#004C54', '#ffffff'],
    ['Alt', '#101010', '#101010', '#101010', '#ffffff', '#004C54', '#101010', '#101010', '#101010'],
    ['Throwback', '#4CA54C', '#ffffff', '#4CA54C', '#ffffff', '#ffffff', '#C0C0C0', '#4CA54C', '#ffffff'],
  ],
  WAS: [
    ['Color', '#5A1414', '#FFB612', '#5A1414', '#ffffff', '#FFB612', '#ffffff', '#FFB612', '#5A1414'],
    ['White', '#5A1414', '#FFB612', '#ffffff', '#5A1414', '#5A1414', '#5A1414', '#FFB612', '#ffffff'],
    ['Alt', '#101010', '#101010', '#101010', '#FFB612', '#5A1414', '#101010', '#FFB612', '#101010'],
  ],
  CHI: [
    ['Color', '#0B162A', '#0B162A', '#0B162A', '#ffffff', '#C83803', '#ffffff', '#C83803', '#0B162A'],
    ['White', '#0B162A', '#0B162A', '#ffffff', '#0B162A', '#0B162A', '#0B162A', '#C83803', '#ffffff'],
    ['Alt', '#C83803', '#0B162A', '#C83803', '#ffffff', '#0B162A', '#ffffff', '#C83803', '#C83803'],
    ['Throwback', '#0B162A', '#0B162A', '#ffffff', '#0B162A', '#C83803', '#0B162A', '#0B162A', '#C83803'],
    ['Rivalry', '#C83803', '#0B162A', '#0B162A', '#C83803', '#C83803', '#C83803', '#0B162A', '#0B162A'],
  ],
  DET: [
    ['Color', '#B0B7BC', '#0076B6', '#0076B6', '#ffffff', '#B0B7BC', '#0076B6', '#0076B6', '#0076B6'],
    ['White', '#B0B7BC', '#0076B6', '#ffffff', '#0076B6', '#0076B6', '#ffffff', '#ffffff', '#ffffff'],
    ['Alt', '#0076B6', '#101010', '#101010', '#0076B6', '#0076B6', '#101010', '#101010', '#101010'],
    ['Throwback', '#B0B7BC', '#9a9a9a', '#0076B6', '#C4C8CB', '#0076B6', '#C4C8CB', '#C4C8CB', '#0076B6'],
    ['Rivalry', '#0076B6', '#101010', '#ececec', '#101010', '#101010', '#ececec', '#101010', '#101010'],
  ],
  GB: [
    ['Color', '#FFB612', '#203731', '#203731', '#ffffff', '#FFB612', '#FFB612', '#203731', '#203731'],
    ['White', '#FFB612', '#203731', '#ffffff', '#203731', '#203731', '#FFB612', '#203731', '#ffffff'],
    ['Throwback', '#8B4A2B', '#101010', '#1F2A4A', '#F2A341', '#F2A341', '#C0663A', '#C0663A', '#1F2A4A'],
    ['Rivalry', '#EDE3CE', '#203731', '#3F4F45', '#EDE3CE', '#FFB612', '#EDE3CE', '#FFB612', '#3F4F45'],
  ],
  MIN: [
    ['Color', '#4F2683', '#101010', '#4F2683', '#ffffff', '#FFC62F', '#ffffff', '#FFC62F', '#4F2683'],
    ['White', '#4F2683', '#101010', '#ffffff', '#4F2683', '#FFC62F', '#4F2683', '#FFC62F', '#ffffff'],
    ['Alt', '#ffffff', '#ffffff', '#ffffff', '#4F2683', '#B0B7BC', '#ffffff', '#4F2683', '#ffffff'],
    ['Throwback', '#4F2683', '#ffffff', '#3F1C70', '#ffffff', '#FFC62F', '#ffffff', '#FFC62F', '#3F1C70'],
    ['Rivalry', '#3B2A55', '#9E7C3C', '#3B2A55', '#ffffff', '#9E7C3C', '#3B2A55', '#ffffff', '#3B2A55'],
  ],
  ATL: [
    ['Home', '#1a1a1a', '#A5ACAF', '#A71930', '#ffffff', '#101010', '#ffffff', '#101010', '#A71930'],
    ['Away', '#1a1a1a', '#A5ACAF', '#ffffff', '#A71930', '#A71930', '#101010', '#A5ACAF', '#ffffff'],
    ['Throwback', '#A71930', '#A5ACAF', '#101010', '#ffffff', '#A71930', '#ffffff', '#A71930', '#ffffff'],
  ],
  CAR: [
    ['Color', '#BFC0BF', '#101820', '#101820', '#ffffff', '#0085CA', '#ffffff', '#0085CA', '#101820'],
    ['White', '#BFC0BF', '#101820', '#ffffff', '#101820', '#0085CA', '#BFC0BF', '#0085CA', '#101820'],
    ['Alt', '#BFC0BF', '#101820', '#0085CA', '#ffffff', '#101820', '#0085CA', '#101820', '#101820'],
    ['Alt 2', '#101820', '#101820', '#101820', '#ffffff', '#0085CA', '#101820', '#0085CA', '#101820'],
  ],
  NO: [
    ['Color', '#D3BC8D', '#101010', '#101010', '#D3BC8D', '#101010', '#101010', '#101010', '#101010'],
    ['White', '#D3BC8D', '#101010', '#ffffff', '#101010', '#101010', '#D3BC8D', '#101010', '#101010'],
    ['Alt', '#101010', '#101010', '#D3BC8D', '#101010', '#D3BC8D', '#101010', '#101010', '#101010'],
    ['Alt 2', '#ffffff', '#B39436', '#ffffff', '#B39436', '#B39436', '#ffffff', '#B39436', '#ffffff'],
  ],
  TB: [
    ['Color', '#34302B', '#101010', '#D50A0A', '#ffffff', '#101010', '#ffffff', '#FF7900', '#101010'],
    ['White', '#34302B', '#101010', '#ffffff', '#D50A0A', '#101010', '#34302B', '#FF7900', '#101010'],
    ['Alt', '#34302B', '#101010', '#34302B', '#ffffff', '#D50A0A', '#34302B', '#D50A0A', '#34302B'],
    ['Throwback', '#ffffff', '#FF7900', '#ffffff', '#FF7900', '#FF7900', '#ffffff', '#FF7900', '#ffffff'],
  ],
  ARI: [
    ['Home', '#ffffff', '#9a9a9a', '#97233F', '#ffffff', '#97233F', '#97233F', '#97233F', '#97233F'],
    ['Away', '#ffffff', '#9a9a9a', '#ffffff', '#97233F', '#97233F', '#ffffff', '#97233F', '#ffffff'],
    ['Rivalries', '#F1E3CF', '#97233F', '#F1E3CF', '#97233F', '#97233F', '#F1E3CF', '#E85A1B', '#97233F'],
    ['Alternate', '#101010', '#101010', '#101010', '#97233F', '#97233F', '#101010', '#97233F', '#101010'],
  ],
  LAR: [
    ['Color', '#003594', '#003594', '#003594', '#FFD100', '#FFD100', '#FFD100', '#003594', '#003594'],
    ['White', '#003594', '#003594', '#ffffff', '#003594', '#FFD100', '#ffffff', '#FFD100', '#ffffff'],
    ['Rivalry', '#101010', '#101010', '#101010', '#ffffff', '#FFD100', '#101010', '#FFD100', '#101010'],
    ['Alt 1', '#ffffff', '#ffffff', '#ffffff', '#003594', '#003594', '#ffffff', '#003594', '#ffffff'],
    ['Alt 2', '#003594', '#003594', '#FFD100', '#003594', '#003594', '#ffffff', '#003594', '#003594'],
  ],
  SF: [
    ['Home', '#B3995D', '#9a9a9a', '#AA0000', '#ffffff', '#ffffff', '#B3995D', '#AA0000', '#AA0000'],
    ['Away', '#B3995D', '#9a9a9a', '#ffffff', '#AA0000', '#AA0000', '#B3995D', '#AA0000', '#AA0000'],
    ['Rivalries', '#101010', '#B3995D', '#101010', '#B3995D', '#AA0000', '#101010', '#AA0000', '#AA0000'],
    ['Throwback', '#B3995D', '#9a9a9a', '#AA0000', '#ffffff', '#ffffff', '#ffffff', '#AA0000', '#AA0000'],
    ['Throwback White', '#B3995D', '#9a9a9a', '#ffffff', '#AA0000', '#AA0000', '#ffffff', '#AA0000', '#ffffff'],
  ],
  SEA: [
    ['Home', '#002244', '#002244', '#002244', '#A5ACAF', '#69BE28', '#002244', '#69BE28', '#002244'],
    ['Away', '#002244', '#002244', '#ffffff', '#002244', '#002244', '#002244', '#69BE28', '#ffffff'],
    ['Rivalries', '#14323a', '#14323a', '#A5ACAF', '#69BE28', '#69BE28', '#A5ACAF', '#002244', '#002244'],
    ['Alternate', '#002244', '#002244', '#69BE28', '#002244', '#002244', '#69BE28', '#002244', '#69BE28'],
    ['Throwback', '#B0B7BC', '#2B4FB5', '#2B4FB5', '#ffffff', '#69BE28', '#B0B7BC', '#2B4FB5', '#2B4FB5'],
  ],
}

function toUniform(r: Row): Uniform {
  const [label, helmet, mask, jersey, numbers, sleeve, pants, stripe, socks] = r
  return { id: label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), label, helmet, mask, jersey, numbers, sleeve, pants, stripe, socks }
}

const BY_TEAM: Record<string, Uniform[]> = Object.fromEntries(Object.entries(ROWS).map(([t, rows]) => [t, rows.map(toUniform)]))

/** A team's sets. Teams without a sheet (the generic Home/Away) get a color set and a white set from their colors. */
export function uniformsFor(team: { id: string; primary: string; secondary: string }): Uniform[] {
  const real = BY_TEAM[team.id]
  if (real) return real
  const p = team.primary
  const s = team.secondary
  return [
    toUniform(['Color', p, '#c4c4c4', p, '#ffffff', s, s, p, p]),
    toUniform(['White', p, '#c4c4c4', '#ffffff', p, p, s, p, '#ffffff']),
  ]
}

export function uniformOf(team: { id: string; primary: string; secondary: string; uniform?: string }): Uniform {
  const all = uniformsFor(team)
  return all.find((u) => u.id === team.uniform) ?? all[0]
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** How far apart two colors look (0–1, rough: weighted RGB distance). */
export function colorGap(a: string, b: string): number {
  const [r1, g1, b1] = rgb(a)
  const [r2, g2, b2] = rgb(b)
  const rm = (r1 + r2) / 2
  const d = Math.sqrt((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2)
  return d / 765
}

/** Do two uniforms read apart on the field? Jerseys matter most, then pants. */
export function clashes(a: Uniform, b: Uniform): boolean {
  return colorGap(a.jersey, b.jersey) < 0.22 && colorGap(a.pants, b.pants) < 0.3
}

/**
 * The sets two teams wear. The home team wears its first set unless it asked for another; the away team
 * wears the one it asked for, else whichever of its first set and its first white set is farther from
 * the home jersey (usually white; against the Cowboys' white, its color).
 */
export function pickUniforms(
  home: { id: string; primary: string; secondary: string },
  away: { id: string; primary: string; secondary: string },
  want: [string | undefined, string | undefined] = [undefined, undefined],
): [string, string] {
  const hs = uniformsFor(home)
  const as = uniformsFor(away)
  const h = hs.find((u) => u.id === want[0]) ?? hs[0]
  const asked = as.find((u) => u.id === want[1])
  if (asked) return [h.id, asked.id]
  // Its first set or its first white one (the Bills list two blue home sets before the white).
  const white = as.find((u) => colorGap(u.jersey, '#ffffff') < 0.08) ?? as[1] ?? as[0]
  let best = colorGap(white.jersey, h.jersey) > colorGap(as[0].jersey, h.jersey) ? white : as[0]
  // Still alike (the Cowboys' white against an all-white home set): whichever set is farthest away.
  if (clashes(h, best)) best = as.reduce((x, y) => (colorGap(y.jersey, h.jersey) > colorGap(x.jersey, h.jersey) ? y : x))
  return [h.id, best.id]
}
