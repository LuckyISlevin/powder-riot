// Trickliste und Punkte
export const GRIFFE = {
  mitte: { name: 'Indy', punkte: 350 }, links: { name: 'Method', punkte: 450 }, rechts: { name: 'Stalefish', punkte: 450 },
  oben: { name: 'Nose Grab', punkte: 400 }, unten: { name: 'Tail Grab', punkte: 400 },
};
// Die völlig unmöglichen
export const UEBER = {
  schuhplattler: { name: 'Schuhplattler', punkte: 5200 },
  luftgitarre: { name: 'Brettl-Gitarre', punkte: 5000 },
  rotor: { name: 'Föhn-Rotor', punkte: 5400 },
  hula: { name: 'Hula-Brettl', punkte: 5000 },
  superbazi: { name: 'Superbazi', punkte: 5600 },
  brotzeit: { name: 'Brotzeit', punkte: 5800 },
  kopfstand: { name: 'Handstand-Spagat', punkte: 5300 },
  laufband: { name: 'Fassl-Lauf', punkte: 5500 },
};
export const UEBER_WAHL = {
  mitte: ['schuhplattler', 'luftgitarre'], links: ['rotor', 'hula'], rechts: ['hula', 'rotor'],
  oben: ['superbazi', 'laufband'], unten: ['brotzeit', 'kopfstand'],
};
export const WORT = 'GAUDI';

export function richtungswahl(x, y) {
  if (Math.abs(x) < 0.4 && Math.abs(y) < 0.4) return 'mitte';
  if (Math.abs(x) >= Math.abs(y)) return x < 0 ? 'links' : 'rechts';
  return y > 0 ? 'oben' : 'unten';
}

// Aus dem Flugprotokoll werden Name, Punkte und eine Kennung für die Wiederholungsstrafe
export function bewerte(f) {
  const dreh = Math.round(Math.abs(f.dreh) / Math.PI) * 180, salto = Math.round(Math.abs(f.salto) / (2 * Math.PI));
  const teile = []; let p = 0;
  if (f.switchStart && (dreh || salto)) { teile.push('Switch'); p += 150; }
  if (salto && dreh >= 360) {
    teile.push(`${salto > 1 ? ['', '', 'Double ', 'Triple ', 'Quad '][Math.min(salto, 4)] : ''}${f.salto > 0 ? 'Misty' : 'Rodeo'} ${dreh}`);
  } else {
    if (salto) teile.push(`${['', '', 'Double ', 'Triple ', 'Quad '][Math.min(salto, 4)]}${f.salto > 0 ? 'Frontflip' : 'Backflip'}`);
    if (dreh) teile.push(String(dreh));
  }
  p += (dreh / 180) * 220 * (1 + dreh / 1080) + salto * 900 * (1 + (salto - 1) * 0.4);
  if (salto && dreh) p *= 1.25;
  for (const g of f.griffe) { teile.push(GRIFFE[g.art].name); p += GRIFFE[g.art].punkte * (0.4 + Math.min(g.dauer, 2.5)); }
  for (const u of f.ueber) { teile.push(UEBER[u].name); p += UEBER[u].punkte; }
  if (f.zeit > 1.1) p += (f.zeit - 1) * 260;
  const kennung = teile.join('+');
  if (!teile.length && f.zeit > 1.6) teile.push('Big Air');
  return { name: teile.join(' + '), punkte: Math.round(p / 10) * 10, kennung };
}
