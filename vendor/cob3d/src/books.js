// The copybooks that cob3d writes as a model loads: how big its tables are,
// and each material's own numbers. COBOL needs to know the size of a table
// when it compiles, so the sizes are written into the source, as a COBOL
// shop would generate a copybook from a data dictionary.

export const WIDE = 1024;                       // columns in every mesh table

const card = lines => lines.map(l => (l.startsWith('*') ? '      ' : '       ') + l).join('\n') + '\n';
const num = v => {
  const s = (Math.round(v * 1e5) / 1e5).toFixed(5).replace(/0+$/, '').replace(/\.$/, '');
  return s === '-0' ? '0' : s;
};
const rows = n => Math.max(1, Math.ceil(n / WIDE));

function table(record, prefix, n, fields, pic = 'COMP-1') {
  return [
    `01 ${record}.`,
    `   05 ${prefix}-ROW OCCURS ${rows(n)} TIMES.`,
    `      10 ${prefix}-COLUMN OCCURS ${WIDE} TIMES.`,
    ...fields.map(f => `         15 ${f.padEnd(20)} ${pic}.`),
  ];
}

/** MESH: the tables a model's triangles and corners are in. */
export function meshBook(vertices, triangles) {
  return card([
    '* MESH: written by cob3d for this model. Do not edit.',
    ...table('TRIANGLES', 'TRI', triangles, ['CORNER-A', 'CORNER-B', 'CORNER-C'], 'PIC S9(9) COMP-5'),
    ...table('POSITIONS', 'POS', vertices, ['POS-X', 'POS-Y', 'POS-Z', 'POS-NODE']),
    ...table('NORMALS-IN', 'NRM', vertices, ['NRM-X', 'NRM-Y', 'NRM-Z']),
    ...table('TANGENTS', 'TAN', vertices, ['TAN-X', 'TAN-Y', 'TAN-Z', 'TAN-W']),
    ...table('UVS', 'UV', vertices, ['UV-U', 'UV-V', 'UV-RATE']),
  ]);
}

/** RANGE: how one draw finds its triangles. From the list of corners, or from FIRST-TRIANGLE on, three CALLs to a triangle. */
export const rangeBook = (first, fromList) => card([`78 FROM-LIST VALUE ${fromList ? 1 : 0}.`, `78 FIRST-TRIANGLE VALUE ${fromList ? 0 : first}.`]);

export const MAPS = ['BASE', 'ORM', 'BUMP', 'LAMP'];
export const mapName = map => `MAP-${map}`;

/** MAPS: one material's four textures, as tables, each with its smaller copies beside it (see mips.js). Every material calls them by the same names, and each
 *  material's draw hands the GPU its own, so materials whose textures are the same size share one program. */
export function mapsBook(material) {
  return card(MAPS.flatMap(map => {
    const { w, h, wide = w } = material.maps[map];
    return [`01 ${mapName(map)}.`, `   05 ${map}-ROW OCCURS ${h} TIMES.`, `      10 ${map}-TEXEL OCCURS ${wide} TIMES.`,
      ...['R', 'G', 'B', 'A'].map(c => `         15 ${map}-${c}`.padEnd(30) + ' COMP-1.')];
  }));
}

/** MATERIAL: one material's numbers. The ones with a VALUE are dials. */
export function materialBook(material, { blend = true } = {}) {
  const f = material.factors, dial = (name, v, lo, hi) => [`01 ${name.padEnd(22)} COMP-1 VALUE ${num(v)}.`,
    ...(lo === undefined ? [] : [`   88 ${(name + '-RANGE').padEnd(19)} VALUE ${num(lo)} THRU ${num(hi)}.`])];
  return card([
    `* MATERIAL ${material.name.replace(/[^\w .-]/g, '').slice(0, 40)}: written by cob3d.`,
    ...MAPS.flatMap(map => { const { w, h, levels = 1 } = material.maps[map];
      return [`78 ${map}-W VALUE ${w}.`, `78 ${map}-H VALUE ${h}.`, `78 ${map}-SIZE VALUE ${Math.max(w, h)}.`, `78 ${map}-LEVELS VALUE ${levels}.`]; }),
    ...MAPS.map(map => `78 HAS-${map} VALUE ${material.maps[map].given ? 1 : 0}.`),
    `78 BLEND-LEVELS VALUE ${blend ? 1 : 0}.`,
    `78 OCCLUSION-IN-ORM VALUE ${f.occlusionInOrm ? 1 : 0}.`,
    ...dial('BASE-FACTOR-R', f.base[0]), ...dial('BASE-FACTOR-G', f.base[1]), ...dial('BASE-FACTOR-B', f.base[2]),
    ...dial('ROUGH-FACTOR', f.roughness, 0, 1), ...dial('METAL-FACTOR', f.metalness, 0, 1),
    ...dial('GLOW-FACTOR-R', f.emissive[0]), ...dial('GLOW-FACTOR-G', f.emissive[1]), ...dial('GLOW-FACTOR-B', f.emissive[2]),
    ...dial('GLOW-STRENGTH', f.emissiveStrength, 0, Math.max(8, f.emissiveStrength * 2)),
    ...dial('BUMP-SCALE', f.normalScale, 0, 2), ...dial('OCCLUSION-STRENGTH', f.occlusionStrength, 0, 1),
  ]);
}
