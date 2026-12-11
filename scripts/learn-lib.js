'use strict';

const CHIP = '<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#070d18"/><rect x="1.2" y="1.2" width="29.6" height="29.6" rx="6" fill="none" stroke="#e4b53c" stroke-width="1.4"/><rect x="10" y="10" width="12" height="12" rx="2" fill="#0e4636" stroke="#d5dee8" stroke-width="1.2"/><path d="M13 10V6M16 10V5M19 10V6M13 22v4M16 22v5M19 22v4M10 13H6M10 16H5M10 19H6M22 13h4M22 16h5M22 19h4" fill="none" stroke="#e4b53c" stroke-width="1.4"/><circle cx="16" cy="16" r="1.7" fill="#e4b53c"/></svg>';

const SVG_STYLE = '<style>text{font-family:ui-sans-serif,system-ui,sans-serif;font-size:22px;fill:#e8eef4}</style>';

function nav(current) {
  function item(href, label, key) {
    const cur = current === key ? ' aria-current="page"' : '';
    return '<a href="' + href + '"' + cur + '>' + label + '</a>';
  }
  return '<nav class="learn-links" aria-label="Learn">' +
    item('/learn/', 'Course', 'course') +
    item('/learn/reference/', 'Reference', 'reference') +
    item('/learn/credits.html', 'Credits', 'credits') +
    item('/ide.html', 'Aetherium', 'ide') +
    item('/', 'Dashboard', 'home') +
    '</nav>';
}

function shell(opts) {
  const title = opts.title;
  const current = opts.current || '';
  const extraCss = (opts.extraCss || []).map(function (href) {
    return '<link rel="stylesheet" href="' + href + '">\n';
  }).join('');
  const extraJs = (opts.extraJs || []).map(function (href) {
    return '<script src="' + href + '"></script>\n';
  }).join('');
  const bodyClass = 'learn-body' + (opts.bodyClass ? ' ' + opts.bodyClass : '');
  return '<!DOCTYPE html>\n<html lang="en" data-theme="dark">\n<head>\n' +
    '<meta charset="UTF-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>' + title + '</title>\n' +
    '<link rel="icon" href="/favicon.ico" sizes="any">\n' +
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n' +
    '<link rel="stylesheet" href="/vendor/pico.min.css">\n' +
    '<link rel="stylesheet" href="/theme.css">\n' +
    '<link rel="stylesheet" href="/learn/learn.css">\n' +
    extraCss +
    '</head>\n<body class="' + bodyClass + '">\n' +
    '<a class="skip" href="#content">Skip to content</a>\n' +
    '<header class="topbar">\n' +
    '<a class="brand" href="/">' + CHIP + '<span class="brand-name">DembySoftwareSystems</span></a>\n' +
    nav(current) +
    '\n</header>\n<main id="content" class="learn-main">\n' +
    opts.body +
    '\n</main>\n<script src="/learn/learn.js"></script>\n' +
    extraJs +
    '</body>\n</html>\n';
}

function creditBanner(note) {
  return '<aside class="credit-banner">' +
    '<p class="credit-name">Darcy Demby, Core Curriculum Designer</p>' +
    '<p class="credit-org">DembySoftwareSystems</p>' +
    (note ? '<p>' + note + '</p>' : '') +
    '</aside>';
}

function byline() {
  return '<p class="byline">Curriculum design and adaptation by <strong>Darcy Demby, Core Curriculum Designer</strong>, DembySoftwareSystems. The source textbooks are by Tony R. Kuphaldt, not by Darcy.</p>';
}

function formulas(items) {
  return '<ul class="formulas">' + items.map(function (pair) {
    return '<li><span class="eq">' + pair[0] + '</span><span class="what">' + pair[1] + '</span></li>';
  }).join('') + '</ul>';
}

function figure(inner, caption, label) {
  return '<figure class="figure"><svg viewBox="0 0 520 200" role="img" aria-label="' + label + '">' +
    SVG_STYLE + inner + '</svg><figcaption>' + caption + '</figcaption></figure>';
}

function worked(n, prompt, steps, answer) {
  const lis = steps.map(function (s) { return '<li>' + s + '</li>'; }).join('');
  return '<article class="problem" id="worked-' + n + '"><h3>Worked problem ' + n + '</h3><p>' + prompt + '</p><ol class="steps">' +
    lis + '</ol><p class="result"><strong>Answer:</strong> ' + answer + '</p></article>';
}

function practice(n, prompt, answer) {
  return '<article class="practice"><h3>Practice ' + n + '</h3><p>' + prompt + '</p><details><summary>Show answer</summary><div class="answer">' +
    answer + '</div></details></article>';
}

function watch(items) {
  return '<aside class="watch"><h2>Watch for</h2><ul>' + items.map(function (s) {
    return '<li>' + s + '</li>';
  }).join('') + '</ul></aside>';
}

function attribution() {
  return '<aside class="license"><h2>Source and license</h2>' +
    '<p>Adapted from Tony R. Kuphaldt, <a href="https://www.ibiblio.org/kuphaldt/electricCircuits/">Lessons in Electric Circuits</a>, Copyright (C) 2000-2023, Tony R. Kuphaldt, and the <a href="https://www.ibiblio.org/kuphaldt/socratic/model/">Modular Electronics Learning project</a>, Copyright © 2016-2026, Tony R. Kuphaldt. Both are <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Commercial reuse is allowed. Give credit, link the license, and say what changed. No warranties are given.</p>' +
    '<p>What changed: this page is a condensed rewrite for a crash course, designed and adapted by Darcy Demby, Core Curriculum Designer, DembySoftwareSystems. The wording, worked problems, practice sets, and SVG figures are new. It is not a verbatim copy. Tony R. Kuphaldt wrote the source textbooks; Darcy did not, and Kuphaldt has not endorsed this site. CC BY 4.0 is not a share-alike license, so this page is not required to stay under CC BY. The credit above is still required. <a href="/learn/credits.html">Credits and licenses</a>.</p></aside>';
}

function lessonNav(prev, next) {
  let html = '<nav class="lesson-nav" aria-label="Units">';
  if (prev) html += '<a class="btn-line" href="' + prev.href + '">← ' + prev.title + '</a>';
  html += '<a class="btn-line" href="/learn/">Course index</a>';
  if (next) html += '<a class="btn-line" href="' + next.href + '">' + next.title + ' →</a>';
  html += '</nav>';
  return html;
}

function lessonPage(unit, index, units) {
  const n = String(index + 1).padStart(2, '0');
  const prev = index > 0 ? { href: '/learn/' + units[index - 1].file, title: units[index - 1].short } : null;
  const next = index < units.length - 1 ? { href: '/learn/' + units[index + 1].file, title: units[index + 1].short } : null;
  const body =
    '<p class="kicker">Unit ' + n + ' of ' + String(units.length).padStart(2, '0') + '</p>\n' +
    '<p class="unit-flag" data-flag="' + unit.id + '">Not marked complete</p>\n' +
    '<h1>' + unit.title + '</h1>\n' +
    byline() + '\n' +
    unit.html + '\n' +
    '<button type="button" class="btn-gold complete-btn" data-complete="' + unit.id + '">Mark unit complete</button>\n' +
    lessonNav(prev, next) + '\n' +
    attribution();
  return shell({
    title: 'Unit ' + n + ' · ' + unit.title + ' · Learn · Demby Software Systems',
    current: '',
    body: body
  });
}

/* Horizontal zigzag resistor. Returns the end x. Width is 76. */
function hRes(x, y) {
  const d = 'M ' + x + ' ' + y + ' h 8 l 6 -10 l 12 20 l 12 -20 l 12 20 l 12 -20 l 6 10 h 8';
  return '<path d="' + d + '" fill="none" stroke="#e4b53c" stroke-width="2" stroke-linejoin="round"/>';
}

function vRes(x, y) {
  const d = 'M ' + x + ' ' + y + ' v 8 l -10 6 l 20 12 l -20 12 l 20 12 l -20 12 l 10 6 v 8';
  return '<path d="' + d + '" fill="none" stroke="#e4b53c" stroke-width="2" stroke-linejoin="round"/>';
}

function wire(x1, y1, x2, y2) {
  return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#d5dee8" stroke-width="2"/>';
}

function battery(x, top, bot) {
  const gapTop = top + 22;
  const longY = gapTop + 8;
  const shortY = longY + 14;
  const gapBot = shortY + 12;
  return wire(x, top, x, gapTop) +
    '<line x1="' + (x - 14) + '" y1="' + longY + '" x2="' + (x + 14) + '" y2="' + longY + '" stroke="#e4b53c" stroke-width="2.4"/>' +
    '<line x1="' + (x - 8) + '" y1="' + shortY + '" x2="' + (x + 8) + '" y2="' + shortY + '" stroke="#e4b53c" stroke-width="2.4"/>' +
    wire(x, gapBot, x, bot) +
    '<text x="' + (x - 26) + '" y="' + (longY - 2) + '" fill="#e4b53c">+</text>';
}

function ground(x, y) {
  return wire(x, y, x, y + 16) +
    '<line x1="' + (x - 14) + '" y1="' + (y + 16) + '" x2="' + (x + 14) + '" y2="' + (y + 16) + '" stroke="#d5dee8" stroke-width="2"/>' +
    '<line x1="' + (x - 9) + '" y1="' + (y + 22) + '" x2="' + (x + 9) + '" y2="' + (y + 22) + '" stroke="#d5dee8" stroke-width="2"/>' +
    '<line x1="' + (x - 4) + '" y1="' + (y + 28) + '" x2="' + (x + 4) + '" y2="' + (y + 28) + '" stroke="#d5dee8" stroke-width="2"/>';
}

function seriesFigure() {
  const y = 46;
  const bot = 158;
  return figure(
    battery(70, y, bot) +
      wire(70, bot, 470, bot) +
      wire(470, y, 470, bot) +
      wire(70, y, 130, y) +
      hRes(130, y) +
      wire(206, y, 270, y) +
      hRes(270, y) +
      wire(346, y, 470, y) +
      '<text x="168" y="28" text-anchor="middle">R1</text>' +
      '<text x="308" y="28" text-anchor="middle">R2</text>' +
      '<text x="96" y="130">V</text>',
    'Series: one path. The same current runs through every part. Voltages add up around the loop.',
    'Series circuit with a battery and two resistors.'
  );
}

function parallelFigure() {
  const top = 36;
  const bot = 164;
  return figure(
    battery(70, top, bot) +
      wire(70, top, 440, top) +
      wire(70, bot, 440, bot) +
      wire(230, top, 230, 44) +
      vRes(230, 44) +
      wire(230, 120, 230, bot) +
      wire(370, top, 370, 44) +
      vRes(370, 44) +
      wire(370, 120, 370, bot) +
      '<text x="196" y="96">R1</text>' +
      '<text x="384" y="96">R2</text>' +
      '<text x="96" y="120">V</text>',
    'Parallel: each branch sees the same voltage. The branch currents add at the nodes.',
    'Parallel circuit with a battery and two resistor branches.'
  );
}

function dividerFigure() {
  const top = 44;
  const bot = 160;
  return figure(
    battery(60, top, bot) +
      wire(60, bot, 310, bot) +
      wire(60, top, 150, top) +
      hRes(150, top) +
      wire(226, top, 310, top) +
      wire(310, top, 310, 52) +
      vRes(310, 52) +
      wire(310, 128, 310, bot) +
      ground(200, bot) +
      wire(310, top, 450, top) +
      '<circle cx="310" cy="44" r="4" fill="#e4b53c"/>' +
      '<text x="188" y="28" text-anchor="middle">R1</text>' +
      '<text x="328" y="100">R2</text>' +
      '<text x="456" y="40">Vout</text>' +
      '<text x="88" y="124">Vin</text>',
    'The bottom resistor is R2, from the output node to ground. Vout = Vin × R2 / (R1 + R2).',
    'Voltage divider: source, top resistor, bottom resistor to ground, output at the middle node.'
  );
}

function rcFigure() {
  const top = 48;
  const bot = 160;
  return figure(
    battery(60, top, bot) +
      wire(60, bot, 330, bot) +
      wire(60, top, 150, top) +
      hRes(150, top) +
      wire(226, top, 330, top) +
      wire(330, top, 330, 78) +
      '<line x1="316" y1="78" x2="344" y2="78" stroke="#e4b53c" stroke-width="2.6"/>' +
      '<line x1="316" y1="92" x2="344" y2="92" stroke="#e4b53c" stroke-width="2.6"/>' +
      wire(330, 92, 330, bot) +
      ground(240, bot) +
      '<text x="188" y="32" text-anchor="middle">R</text>' +
      '<text x="354" y="90">C</text>' +
      '<text x="88" y="124">V</text>',
    'A series resistor and a capacitor to ground. The time constant is τ = R C.',
    'RC circuit: battery, resistor, and capacitor to ground.'
  );
}

function inductorFigure() {
  return figure(
    wire(40, 100, 120, 100) +
      '<path d="M120 100 q 14 -28 28 0 q 14 28 28 0 q 14 -28 28 0 q 14 28 28 0" fill="none" stroke="#e4b53c" stroke-width="2"/>' +
      wire(232, 100, 300, 100) +
      '<path d="M360 70 h 70 v 60 h -70" fill="none" stroke="#d5dee8" stroke-width="2"/>' +
      '<polygon points="400,78 430,108 400,108" fill="none" stroke="#e4b53c" stroke-width="2"/>' +
      '<line x1="432" y1="78" x2="432" y2="118" stroke="#e4b53c" stroke-width="2"/>' +
      '<text x="150" y="70">L</text>' +
      '<text x="360" y="56">coil</text>' +
      '<text x="448" y="100">cathode to +</text>',
    'Left: an inductor. Right: a flyback diode across a coil. The cathode (the bar) faces the positive supply, so the diode is off while the coil is powered.',
    'An inductor symbol, and a coil with a flyback diode, cathode toward the positive rail.'
  );
}

function ledFigure() {
  const top = 64;
  const bot = 164;
  return figure(
    battery(56, top, bot) +
      wire(56, bot, 470, bot) +
      wire(470, top, 470, bot) +
      wire(56, top, 140, top) +
      hRes(140, top) +
      wire(216, top, 290, top) +
      '<polygon points="290,48 290,80 318,64" fill="none" stroke="#e4b53c" stroke-width="2"/>' +
      '<line x1="322" y1="48" x2="322" y2="80" stroke="#e4b53c" stroke-width="2"/>' +
      '<path d="M330 52 l12 -10 M332 64 h14 M330 76 l12 10" fill="none" stroke="#e4b53c" stroke-width="1.6"/>' +
      wire(322, top, 470, top) +
      '<text x="178" y="46" text-anchor="middle">R</text>' +
      '<text x="286" y="100">anode</text>' +
      '<text x="330" y="100">cathode</text>',
    'The arrow side of the LED is the anode (positive). The bar is the cathode. The resistor sets the current.',
    'LED circuit: battery, current-limiting resistor, and LED, anode toward the resistor.'
  );
}

function transistorFigure() {
  return figure(
    wire(40, 40, 300, 40) +
      wire(300, 40, 300, 70) +
      hRes(150, 40) +
      '<polygon points="250,36 274,52 250,52" fill="none" stroke="#e4b53c" stroke-width="2"/>' +
      '<line x1="276" y1="36" x2="276" y2="58" stroke="#e4b53c" stroke-width="2"/>' +
      wire(276, 46, 300, 46) +
      '<line x1="250" y1="78" x2="250" y2="150" stroke="#e4b53c" stroke-width="2.4"/>' +
      wire(160, 114, 250, 114) +
      '<path d="M250 90 L290 70" fill="none" stroke="#e4b53c" stroke-width="2"/>' +
      '<path d="M250 138 L300 162" fill="none" stroke="#e4b53c" stroke-width="2"/>' +
      '<polygon points="292,154 308,166 286,166" fill="#e4b53c"/>' +
      ground(300, 162) +
      hRes(70, 114) +
      '<text x="40" y="108">GPIO</text>' +
      '<text x="70" y="108">Rb</text>' +
      '<text x="168" y="28">Rc</text>' +
      '<text x="210" y="100">B</text>' +
      '<text x="292" y="64">C</text>' +
      '<text x="248" y="176">E</text>' +
      '<text x="40" y="36">+</text>',
    'Low-side NPN switch. The emitter arrow points out, to ground. The load and its resistor sit on the collector. Rb keeps the base current finite.',
    'NPN transistor switching an LED: base resistor from a GPIO, emitter to ground, LED and resistor on the collector.'
  );
}

function breadboardFigure() {
  let holes = '';
  for (let col = 0; col < 6; col++) {
    for (let row = 0; row < 5; row++) {
      const cx = 150 + col * 48;
      const cy = 36 + row * 26;
      holes += '<circle cx="' + cx + '" cy="' + cy + '" r="5" fill="none" stroke="#d5dee8" stroke-width="1.6"/>';
    }
  }
  return figure(
    '<rect x="128" y="16" width="36" height="140" rx="8" fill="rgba(228,181,60,0.16)" stroke="#e4b53c" stroke-width="1.5"/>' +
      holes +
      wire(150, 88, 210, 88) +
      hRes(210, 88) +
      wire(286, 88, 294, 88) +
      '<text x="70" y="90">leads in different columns</text>' +
      '<text x="146" y="176">column 1 is one node</text>',
    'Five holes in a column are connected inside the board. A part only does something if its leads land in different columns. The center channel of a real breadboard splits the two halves.',
    'Breadboard fragment: five holes in a column highlighted as one node, and a resistor spanning to another column.'
  );
}

function meterFigure() {
  const top = 70;
  const bot = 164;
  return figure(
    battery(48, top, bot) +
      wire(48, bot, 340, bot) +
      wire(340, top, 340, bot) +
      wire(48, top, 120, top) +
      hRes(120, top) +
      wire(196, top, 340, top) +
      '<circle cx="450" cy="100" r="28" fill="#0c1624" stroke="#e4b53c" stroke-width="2"/>' +
      '<text x="450" y="106" text-anchor="middle" fill="#e4b53c">V</text>' +
      '<path d="M428 82 C400 40 220 36 158 52" fill="none" stroke="#e4b53c" stroke-width="1.6"/>' +
      '<path d="M430 122 C400 150 230 150 196 84" fill="none" stroke="#d5dee8" stroke-width="1.6"/>' +
      '<text x="158" y="52" text-anchor="middle">R</text>',
    'Voltage is measured in parallel. The red lead goes to the more positive end of the part. Current is different: the meter has to be inserted in series, and the red lead moves to the current jack.',
    'Voltmeter connected in parallel across a resistor.'
  );
}

function safetyFigure() {
  return figure(
    '<rect x="48" y="48" width="78" height="112" rx="8" fill="#0c1624" stroke="#e4b53c" stroke-width="2"/>' +
      '<rect x="70" y="34" width="14" height="16" fill="#e4b53c"/>' +
      '<rect x="92" y="38" width="14" height="12" fill="#d5dee8"/>' +
      '<text x="87" y="112" text-anchor="middle">9 V</text>' +
      '<text x="87" y="184" text-anchor="middle">this course</text>' +
      '<rect x="250" y="78" width="90" height="64" rx="8" fill="#0c1624" stroke="#d5dee8" stroke-width="2"/>' +
      '<line x1="274" y1="78" x2="274" y2="46" stroke="#d5dee8" stroke-width="3"/>' +
      '<line x1="316" y1="78" x2="316" y2="46" stroke="#d5dee8" stroke-width="3"/>' +
      '<line x1="236" y1="52" x2="354" y2="156" stroke="#e4b53c" stroke-width="3"/>' +
      '<line x1="354" y1="52" x2="236" y2="156" stroke="#e4b53c" stroke-width="3"/>' +
      '<text x="295" y="184" text-anchor="middle">mains — stop</text>',
    'A 9 V battery or a USB 5 V supply is the power for every circuit in this course. Wall outlets stay closed.',
    'A 9 volt battery marked as in scope, and a mains plug crossed out.'
  );
}

module.exports = {
  shell: shell,
  creditBanner: creditBanner,
  byline: byline,
  formulas: formulas,
  figure: figure,
  worked: worked,
  practice: practice,
  watch: watch,
  attribution: attribution,
  lessonPage: lessonPage,
  seriesFigure: seriesFigure,
  parallelFigure: parallelFigure,
  dividerFigure: dividerFigure,
  rcFigure: rcFigure,
  inductorFigure: inductorFigure,
  ledFigure: ledFigure,
  transistorFigure: transistorFigure,
  breadboardFigure: breadboardFigure,
  meterFigure: meterFigure,
  safetyFigure: safetyFigure
};
