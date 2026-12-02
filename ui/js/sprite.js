/* Pixel-art character as an SVG built from a 16 x 14 grid. The face changes with mood. */
(function (LockIn) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const W = 16;

  // Body without a face. O outline, S skin, W shine, H headband.
  const BODY = [
    '.....OOOOOO.....',
    '...OOSSSSSSOO...',
    '..OSWWSSSSSSSO..',
    '.OSWSSSSSSSSSSO.',
    '.OHHHHHHHHHHHHO.',
    'OHHHHHHHHHHHHHHO',
    'OSSSSSSSSSSSSSSO',
    'OSSSSSSSSSSSSSSO',
    'OSSSSSSSSSSSSSSO',
    'OSSSSSSSSSSSSSSO',
    'OSSSSSSSSSSSSSSO',
    '.OSSSSSSSSSSSSO.',
    '.OOSSSSSSSSSSOO.',
    '..OOOOO..OOOOO..',
  ];

  // Face parts: [col, row, colorKey]
  const EYES_OPEN = [[4, 7, 'W'], [5, 7, 'K'], [4, 8, 'K'], [5, 8, 'K'], [10, 7, 'W'], [11, 7, 'K'], [10, 8, 'K'], [11, 8, 'K']];
  const EYES_CLOSED = [[4, 8, 'K'], [5, 8, 'K'], [10, 8, 'K'], [11, 8, 'K']];
  const EYES_HAPPY = [[4, 7, 'K'], [5, 7, 'K'], [3, 8, 'K'], [6, 8, 'K'], [10, 7, 'K'], [11, 7, 'K'], [9, 8, 'K'], [12, 8, 'K']];
  const EYES_TIRED = [[4, 7, 'K'], [5, 7, 'K'], [4, 8, 'K'], [5, 8, 'L'], [10, 7, 'K'], [11, 7, 'K'], [10, 8, 'L'], [11, 8, 'K']];
  const BLUSH = [[2, 9, 'B'], [3, 9, 'B'], [12, 9, 'B'], [13, 9, 'B']];
  const MOUTH_FLAT = [[7, 10, 'K'], [8, 10, 'K']];
  const MOUTH_SMILE = [[6, 10, 'K'], [9, 10, 'K'], [7, 11, 'K'], [8, 11, 'K']];
  const MOUTH_FROWN = [[7, 10, 'K'], [8, 10, 'K'], [6, 11, 'K'], [9, 11, 'K']];
  const MOUTH_SMALL = [[7, 10, 'K']];
  const SWEAT = [[15, 2, 'D'], [14, 3, 'D'], [15, 3, 'D']];

  const BASE_COLORS = {
    O: '#4a3226', S: '#fdd5a6', W: '#ffffff', H: '#e8735f', K: '#3a241a', B: '#f4a8a0', D: '#8fc4ef', L: '#3a241a',
  };

  const MOODS = {
    thriving: { open: EYES_HAPPY, closed: EYES_CLOSED, mouth: MOUTH_SMILE, extra: BLUSH, colors: {} },
    okay: { open: EYES_OPEN, closed: EYES_CLOSED, mouth: MOUTH_FLAT, extra: BLUSH, colors: {} },
    struggling: { open: EYES_OPEN, closed: EYES_CLOSED, mouth: MOUTH_FROWN, extra: BLUSH.concat(SWEAT), colors: {} },
    drained: { open: EYES_TIRED, closed: EYES_CLOSED, mouth: MOUTH_FROWN, extra: [], colors: { S: '#ead7c2', L: '#8f7a6c' } },
    unknown: { open: EYES_OPEN, closed: EYES_CLOSED, mouth: MOUTH_SMALL, extra: [], colors: { S: '#efe0cc' } },
  };

  // Level looks (see LockIn.progress LOOKS). Star pin sits on the headband; the crown uses the
  // two spare rows above the head (the body is drawn 2 rows down).
  const HEAD_TOP = 2;
  const STAR_PIN = [[4, 4, 'Y'], [3, 5, 'Y'], [4, 5, 'Y'], [5, 5, 'Y']];
  const CROWN = [
    [5, 0, 'Y'], [7, 0, 'R'], [8, 0, 'R'], [10, 0, 'Y'],
    [5, 1, 'Y'], [6, 1, 'Y'], [7, 1, 'Y'], [8, 1, 'Y'], [9, 1, 'Y'], [10, 1, 'Y'],
  ];
  const LOOK_COLORS = { Y: '#f4cc4c', R: '#e8735f' };

  // Each new life (after the graveyard) gets a different body: skin color plus a topper in the two
  // spare rows above the head. A crown (Lv 7) replaces the topper.
  const TOPPERS = {
    sprout: [[7, 0, 'G'], [9, 0, 'G'], [8, 1, 'G']],
    ears: [[4, 0, 'O'], [4, 1, 'O'], [5, 1, 'S'], [11, 0, 'O'], [11, 1, 'O'], [10, 1, 'S']],
    antenna: [[8, 0, 'R'], [8, 1, 'O']],
    bow: [[6, 0, 'P'], [6, 1, 'P'], [7, 1, 'O'], [8, 1, 'O'], [9, 0, 'P'], [9, 1, 'P']],
  };
  const VARIANTS = [
    { name: 'classic', colors: {} },
    { name: 'mint', colors: { S: '#c4e8b4' }, topper: 'sprout' },
    { name: 'lilac', colors: { S: '#dccaf2' }, topper: 'ears' },
    { name: 'sky', colors: { S: '#c3e1f6' }, topper: 'antenna' },
    { name: 'rose', colors: { S: '#f8c9d2' }, topper: 'bow' },
  ];
  const TOPPER_COLORS = { G: '#5aa04a', P: '#e86f9a' };

  function variantFor(life) {
    const n = Math.max(1, Math.floor(Number(life) || 1));
    return VARIANTS[(n - 1) % VARIANTS.length];
  }

  function rect(x, y, fill) {
    const r = document.createElementNS(SVG_NS, 'rect');
    r.setAttribute('x', x);
    r.setAttribute('y', y);
    r.setAttribute('width', 1.02);
    r.setAttribute('height', 1.02);
    r.setAttribute('fill', fill);
    return r;
  }

  function group(className, pixels, colors) {
    const g = document.createElementNS(SVG_NS, 'g');
    if (className) g.setAttribute('class', className);
    pixels.forEach(([x, y, key]) => g.appendChild(rect(x, y, colors[key])));
    return g;
  }

  function bodyPixels() {
    const pixels = [];
    BODY.forEach((row, y) => {
      [...row].forEach((ch, x) => { if (ch !== '.') pixels.push([x, y, ch]); });
    });
    return pixels;
  }

  /**
   * Returns an <svg> of the character. moodKey picks the face (falls back to "unknown");
   * look ({ band, star, crown, name } from LockIn.progress.lookFor) picks the level cosmetics.
   */
  function build(moodKey, look, life) {
    const mood = MOODS[moodKey] || MOODS.unknown;
    const gear = look || {};
    const variant = variantFor(life);
    // Drained/unknown pale the classic skin only; other bodies keep their color (dimmed by CSS where needed).
    const moodColors = variant.colors.S ? Object.assign({}, mood.colors, { S: variant.colors.S }) : mood.colors;
    const colors = Object.assign({}, BASE_COLORS, LOOK_COLORS, TOPPER_COLORS, variant.colors, moodColors,
      gear.band ? { H: gear.band } : {});
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${BODY.length + HEAD_TOP}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Character (${variant.name}), mood: ${moodKey || 'unknown'}${gear.name ? `, wearing ${gear.name}` : ''}`);
    const body = document.createElementNS(SVG_NS, 'g');
    body.setAttribute('transform', `translate(0 ${HEAD_TOP})`);
    body.appendChild(group('', bodyPixels().concat(gear.star ? STAR_PIN : []), colors));
    body.appendChild(group('', mood.extra.concat(mood.mouth), colors));
    body.appendChild(group('eyes-open', mood.open, colors));
    body.appendChild(group('eyes-closed', mood.closed, colors));
    svg.appendChild(body);
    if (gear.crown) svg.appendChild(group('', CROWN, colors));
    else if (variant.topper) svg.appendChild(group('', TOPPERS[variant.topper], colors));
    return svg;
  }

  LockIn.sprite = { build };
})(window.LockIn = window.LockIn || {});
