/* ShapeLab 3D — Approximate animal visual-field values (horizontal plane, head level, eyes at rest).
   total = angle seen by at least one eye; binocular = angle seen by both eyes.
   These are rounded teaching values. Real animals vary by breed, individual, eye movement and posture. */

export const COLOURS = { left: '#2563EB', right: '#EA580C', both: '#16A34A', blind: '#334155' };

export const ANIMALS = {
  human: {
    name: 'Human', total: 200, binocular: 120, eyeHeight: 1.6, eyeGap: 0.18,
    note: 'Forward-facing eyes: a wide overlap for judging depth, but nothing behind the head is visible.',
    range: 'About 200° total with about 120° overlap.',
    blind: 'Large area behind the head.',
    sources: [['StatPearls: Humphrey Visual Field', 'https://www.ncbi.nlm.nih.gov/books/NBK585112/']],
  },
  horse: {
    name: 'Horse', total: 350, binocular: 65, eyeHeight: 1.6, eyeGap: 0.5, nearBlind: 1.2,
    note: 'Side-set eyes of a prey animal: almost all-round view. It moves its head to aim the narrow overlap.',
    range: 'Up to about 350° total; overlap about 55–80°.',
    blind: 'Directly behind, and close in front (about 1–1.2 m ahead, below the line of the nose).',
    sources: [['UC Davis: equine ophthalmology', 'https://cehhorsereport.vetmed.ucdavis.edu/node/1391'], ['Equine vision overview', 'https://www.wikipedia.org/wiki/Horse_eye']],
  },
  cow: {
    name: 'Cow', total: 330, binocular: 35, eyeHeight: 1.35, eyeGap: 0.45, nearBlind: 0.6,
    note: 'Panoramic view with little overlap, so depth judgement ahead is limited.',
    range: 'About 300–330° total; overlap about 25–50°.',
    blind: 'Directly behind. A small area very close in front is also hidden (size drawn here is illustrative).',
    sources: [['NSW Education: cattle', 'https://education.nsw.gov.au/teaching-and-learning/animals-in-schools/animals-in-schools-species/animals-in-schools-cattle/cattle-introduction'], ['Texas A&M: steer vision diagram', 'https://mct.tamu.edu/resources/steer-vision-diagram/']],
  },
  dog: {
    name: 'Dog', total: 240, binocular: 45, eyeHeight: 0.55, eyeGap: 0.14,
    note: 'Wider view than a human, with less overlap. Short-nosed and long-nosed breeds differ noticeably.',
    range: 'About 240° total; overlap about 30–60° (strongly breed dependent).',
    blind: 'Behind the head.',
    sources: [['P. Miller, DVM: What do dogs and cats see?', 'https://www.vin.com/apputil/content/defaultadv1.aspx?pId=11132&id=3844144']],
  },
  cat: {
    name: 'Cat', total: 200, binocular: 140, eyeHeight: 0.3, eyeGap: 0.08,
    note: 'A hunter: large overlap for judging the distance of a pounce.',
    range: 'About 200° total; overlap commonly quoted up to about 140° (some studies report less).',
    blind: 'Large area behind the head.',
    sources: [['P. Miller, DVM: What do dogs and cats see?', 'https://www.vin.com/apputil/content/defaultadv1.aspx?pId=11132&id=3844144']],
  },
  rabbit: {
    name: 'Rabbit', total: 360, binocular: 24, eyeHeight: 0.22, eyeGap: 0.09, nearBlind: 0.35,
    note: 'Eyes high on the sides of the head give a view all the way round, with a narrow overlap ahead.',
    range: 'About 360° total; frontal overlap about 24° in the alert “freeze” posture.',
    blind: 'Small area close below and in front of the nose (size drawn here is illustrative).',
    sources: [['Hughes & Vaney: rabbit binocular field (J. Comp. Neurol.)', 'https://onlinelibrary.wiley.com/doi/abs/10.1002/cne.902040205']],
  },
  bird: {
    name: 'Bird (pigeon)', total: 320, binocular: 22, eyeHeight: 0.3, eyeGap: 0.06,
    note: 'This is a pigeon. Birds differ enormously: an owl has a far wider overlap and a much larger blind area.',
    range: 'Overlap about 20–30°. The total (drawn as 320°) is the least certain value here.',
    blind: 'A sector behind the head.',
    sources: [['Binocular overlap table (pigeon 22°)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6632579/table/T1'], ['G. Martin: What is binocular vision for in birds?', 'https://jov.arvojournals.org/article.aspx?articleid=2203950']],
  },
  fish: {
    name: 'Fish (zebrafish)', total: 339, binocular: 33, eyeHeight: 0.6, eyeGap: 0.07, underwater: true,
    note: 'This is a zebrafish, a tiny fish: the scene is not to its scale. Other fish species differ.',
    range: 'Measured: about 339° total, 33° overlap, 21° blind behind.',
    blind: 'Narrow wedge behind the tail.',
    sources: [['Pita et al. (2015), PeerJ: zebrafish visual fields', 'https://peerj.com/articles/1113']],
  },
};

/* Signed angle in (-180, 180]; negative = to the animal's left. */
export const wrap180 = (a) => { const x = ((((a + 180) % 360) + 360) % 360) - 180; return x === -180 ? 180 : x; };

/* Angular intervals (degrees from straight ahead) for each region. */
export function fieldRegions({ total, binocular }) {
  const t = Math.min(360, Math.max(0, total));
  const b = Math.min(binocular, t);
  return { left: [-t / 2, b / 2], right: [-b / 2, t / 2], both: [-b / 2, b / 2], monoEach: (t - b) / 2, blind: 360 - t };
}

export function classify(azimuth, values, eyes = { left: true, right: true }) {
  const a = wrap180(azimuth);
  const r = fieldRegions(values);
  const inside = ([lo, hi]) => a >= lo - 1e-9 && a <= hi + 1e-9;
  const L = eyes.left && (inside(r.left) || (values.total >= 360 && a === 180));
  const R = eyes.right && inside(r.right);
  return L && R ? 'both' : L ? 'left' : R ? 'right' : 'blind';
}
