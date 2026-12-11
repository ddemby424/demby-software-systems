'use strict';

const fs = require('fs');
const path = require('path');
const lib = require('./learn-lib');
const calc = require('../public/learn/reference/calc');

const PAGES = [
  ['/learn/reference/', 'Overview'],
  ['/learn/reference/resistors.html', 'Resistors'],
  ['/learn/reference/capacitors.html', 'Capacitors'],
  ['/learn/reference/formulas.html', 'Formulas'],
  ['/learn/reference/parts.html', 'Parts'],
  ['/learn/reference/workshop.html', 'Workshop']
];

function refNav(currentHref) {
  return '<ul class="ref-nav">' + PAGES.map(function (pair) {
    const on = pair[0] === currentHref ? ' aria-current="page"' : '';
    return '<li><a href="' + pair[0] + '"' + on + '>' + pair[1] + '</a></li>';
  }).join('') + '</ul>';
}

function page(opts) {
  const banner = opts.banner
    ? lib.creditBanner(opts.banner)
    : '<p class="byline">Reference handbook. Curriculum design by <strong>Darcy Demby, Core Curriculum Designer</strong>, DembySoftwareSystems. Pinouts are original drawings of public package facts. Confirm every pin on the manufacturer datasheet before you build.</p>';
  return lib.shell({
    title: opts.title + ' · Reference · Demby Software Systems',
    current: 'reference',
    bodyClass: 'ref-body',
    extraCss: ['/learn/reference/reference.css'],
    extraJs: ['/learn/reference/calc.js', '/learn/reference/reference.js'],
    body: '<p class="kicker">Learn · Reference</p>\n<h1>' + opts.title + '</h1>\n' +
      banner + '\n' + refNav(opts.href) + '\n' + opts.body
  });
}

function table(headers, rows) {
  return '<div class="table-wrap"><table><thead><tr>' +
    headers.map(function (h) { return '<th>' + h + '</th>'; }).join('') +
    '</tr></thead><tbody>' +
    rows.map(function (row) {
      return '<tr>' + row.map(function (cell) { return '<td>' + cell + '</td>'; }).join('') + '</tr>';
    }).join('') +
    '</tbody></table></div>';
}

function swatch(name, hex, fg) {
  return '<span class="swatch" style="background:' + hex + ';color:' + fg + '">' + name + '</span>';
}

function dip(aria, rows) {
  const h = 36 + rows.length * 28;
  let marks = '<rect x="150" y="16" width="180" height="' + (h - 28) + '" rx="10" fill="#0c1624" stroke="#e4b53c" stroke-width="2"/>';
  marks += '<path d="M214 16 a16 10 0 0 0 32 0" fill="#070d18" stroke="#e4b53c" stroke-width="1.6"/>';
  rows.forEach(function (row, i) {
    const y = 40 + i * 28;
    const leftN = i + 1;
    const rightN = rows.length * 2 - i;
    marks += '<line x1="132" y1="' + y + '" x2="150" y2="' + y + '" stroke="#e4b53c" stroke-width="2"/>';
    marks += '<text x="124" y="' + (y + 4) + '" text-anchor="end">' + leftN + ' ' + row[0] + '</text>';
    marks += '<line x1="330" y1="' + y + '" x2="348" y2="' + y + '" stroke="#d5dee8" stroke-width="2"/>';
    marks += '<text x="356" y="' + (y + 4) + '">' + rightN + ' ' + row[1] + '</text>';
  });
  return '<div class="pinout"><svg viewBox="0 0 520 ' + h + '" role="img" aria-label="' + aria + '"><style>text{font-family:ui-sans-serif,system-ui,sans-serif;font-size:18px;fill:#e8eef4}</style>' + marks + '</svg></div>';
}

function threePin(aria, labels, caption) {
  return '<div class="pinout"><svg viewBox="0 0 420 184" role="img" aria-label="' + aria + '"><style>text{font-family:ui-sans-serif,system-ui,sans-serif;font-size:18px;fill:#e8eef4}</style>' +
    '<rect x="130" y="16" width="160" height="78" rx="6" fill="#0c1624" stroke="#e4b53c" stroke-width="2"/>' +
    '<line x1="160" y1="94" x2="160" y2="124" stroke="#d5dee8" stroke-width="3"/>' +
    '<line x1="210" y1="94" x2="210" y2="124" stroke="#d5dee8" stroke-width="3"/>' +
    '<line x1="260" y1="94" x2="260" y2="124" stroke="#d5dee8" stroke-width="3"/>' +
    '<text x="160" y="140" text-anchor="middle">' + labels[0] + '</text>' +
    '<text x="210" y="140" text-anchor="middle">' + labels[1] + '</text>' +
    '<text x="260" y="140" text-anchor="middle">' + labels[2] + '</text>' +
    '<text x="210" y="168" text-anchor="middle" fill="#e4b53c" font-size="16">' + caption + '</text>' +
    '</svg></div>';
}

function symbol(name, inner) {
  return '<figure><svg viewBox="0 0 120 72" role="img" aria-label="' + name + '">' + inner + '</svg><figcaption>' + name + '</figcaption></figure>';
}

const symbols = [
  symbol('Resistor', '<path d="M8 36 h16 l6 -12 l12 24 l12 -24 l12 24 l12 -24 l6 12 h16" fill="none" stroke="#e4b53c" stroke-width="2"/>'),
  symbol('Capacitor', '<line x1="8" y1="36" x2="52" y2="36" stroke="#d5dee8" stroke-width="2"/><line x1="52" y1="18" x2="52" y2="54" stroke="#e4b53c" stroke-width="3"/><line x1="64" y1="18" x2="64" y2="54" stroke="#e4b53c" stroke-width="3"/><line x1="64" y1="36" x2="112" y2="36" stroke="#d5dee8" stroke-width="2"/>'),
  symbol('Polarized cap', '<line x1="8" y1="36" x2="52" y2="36" stroke="#d5dee8" stroke-width="2"/><line x1="52" y1="18" x2="52" y2="54" stroke="#e4b53c" stroke-width="3"/><path d="M64 18 q8 18 0 36" fill="none" stroke="#e4b53c" stroke-width="2"/><line x1="64" y1="36" x2="112" y2="36" stroke="#d5dee8" stroke-width="2"/><text x="70" y="16" fill="#e4b53c" font-size="12">+</text>'),
  symbol('Inductor', '<path d="M8 40 h16 q10 -18 20 0 q10 18 20 0 q10 -18 20 0 h16" fill="none" stroke="#e4b53c" stroke-width="2"/>'),
  symbol('Diode', '<line x1="8" y1="36" x2="44" y2="36" stroke="#d5dee8" stroke-width="2"/><polygon points="44,20 44,52 70,36" fill="none" stroke="#e4b53c" stroke-width="2"/><line x1="72" y1="20" x2="72" y2="52" stroke="#e4b53c" stroke-width="2"/><line x1="72" y1="36" x2="112" y2="36" stroke="#d5dee8" stroke-width="2"/>'),
  symbol('LED', '<line x1="8" y1="36" x2="40" y2="36" stroke="#d5dee8" stroke-width="2"/><polygon points="40,22 40,50 64,36" fill="none" stroke="#e4b53c" stroke-width="2"/><line x1="66" y1="22" x2="66" y2="50" stroke="#e4b53c" stroke-width="2"/><path d="M74 24 l10 -8 M76 32 h10" fill="none" stroke="#e4b53c" stroke-width="1.5"/><line x1="66" y1="36" x2="112" y2="36" stroke="#d5dee8" stroke-width="2"/>'),
  symbol('NPN', '<line x1="48" y1="16" x2="48" y2="56" stroke="#e4b53c" stroke-width="2"/><line x1="8" y1="36" x2="48" y2="36" stroke="#d5dee8" stroke-width="2"/><path d="M48 24 L78 12" fill="none" stroke="#e4b53c" stroke-width="2"/><path d="M48 48 L78 60" fill="none" stroke="#e4b53c" stroke-width="2"/><polygon points="70,54 82,62 66,62" fill="#e4b53c"/>'),
  symbol('PNP', '<line x1="48" y1="16" x2="48" y2="56" stroke="#e4b53c" stroke-width="2"/><line x1="8" y1="36" x2="48" y2="36" stroke="#d5dee8" stroke-width="2"/><path d="M48 24 L78 12" fill="none" stroke="#e4b53c" stroke-width="2"/><path d="M48 48 L78 60" fill="none" stroke="#e4b53c" stroke-width="2"/><polygon points="56,44 48,52 60,54" fill="#e4b53c"/>'),
  symbol('N-MOSFET', '<line x1="46" y1="16" x2="46" y2="28" stroke="#e4b53c" stroke-width="2"/><line x1="46" y1="32" x2="46" y2="44" stroke="#e4b53c" stroke-width="2"/><line x1="46" y1="48" x2="46" y2="60" stroke="#e4b53c" stroke-width="2"/><line x1="38" y1="16" x2="38" y2="56" stroke="#d5dee8" stroke-width="2"/><line x1="8" y1="36" x2="38" y2="36" stroke="#d5dee8" stroke-width="2"/><path d="M46 22 H78 V12" fill="none" stroke="#e4b53c" stroke-width="2"/><path d="M46 54 H70 V64" fill="none" stroke="#e4b53c" stroke-width="2"/><polygon points="62,58 74,66 62,66" fill="#e4b53c"/>'),
  symbol('Ground', '<line x1="60" y1="8" x2="60" y2="28" stroke="#d5dee8" stroke-width="2"/><line x1="40" y1="28" x2="80" y2="28" stroke="#e4b53c" stroke-width="2"/><line x1="46" y1="36" x2="74" y2="36" stroke="#e4b53c" stroke-width="2"/><line x1="52" y1="44" x2="68" y2="44" stroke="#e4b53c" stroke-width="2"/>'),
  symbol('Battery', '<line x1="8" y1="36" x2="40" y2="36" stroke="#d5dee8" stroke-width="2"/><line x1="40" y1="18" x2="40" y2="54" stroke="#e4b53c" stroke-width="2"/><line x1="52" y1="26" x2="52" y2="46" stroke="#e4b53c" stroke-width="2"/><line x1="52" y1="36" x2="90" y2="36" stroke="#d5dee8" stroke-width="2"/><text x="28" y="16" fill="#e4b53c" font-size="12">+</text>'),
  symbol('Switch', '<line x1="8" y1="40" x2="36" y2="40" stroke="#d5dee8" stroke-width="2"/><circle cx="40" cy="40" r="4" fill="#e4b53c"/><line x1="44" y1="36" x2="84" y2="18" stroke="#e4b53c" stroke-width="2"/><circle cx="88" cy="40" r="4" fill="none" stroke="#e4b53c"/><line x1="92" y1="40" x2="112" y2="40" stroke="#d5dee8" stroke-width="2"/>')
].join('');

function card(id, name, drawing, specs, circuit, link, linkText) {
  return '<article class="part-card" id="' + id + '"><h2>' + name + '</h2>' + drawing +
    '<ul>' + specs.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ul>' +
    '<p><strong>Typical circuit.</strong> ' + circuit + '</p>' +
    '<p><a href="' + link + '">' + linkText + '</a></p></article>';
}

const colorRows = calc.DIGIT_COLORS.map(function (c) {
  return [
    swatch(c.name, c.hex, c.fg),
    String(c.digit),
    '×' + (c.mult >= 1000 ? calc.formatOhms(c.mult).replace(' Ω', '') : String(c.mult))
  ];
});

const tolRows = calc.TOLERANCE.map(function (c) {
  return [swatch(c.name, c.hex, c.fg), '±' + c.tol + '%'];
});

const e12 = calc.E12.join(', ');
const e24extra = calc.E24.filter(function (n) { return calc.E12.indexOf(n) === -1; }).join(', ');

const resistorPage = page({
  href: '/learn/reference/resistors.html',
  title: 'Resistor color code',
  body: '<p class="lede">Read the bands from the end closest to a band. A wider gap sits before the tolerance band. Gold and silver are never digit colors. They are multipliers or tolerances.</p>' +
    '<form class="calc" id="resistor-calc"><h2>Band calculator</h2>' +
    '<div class="field-row"><label><input type="radio" name="bands" value="4" checked> 4-band</label>' +
    '<label><input type="radio" name="bands" value="5"> 5-band</label>' +
    '<label><input type="radio" name="bands" value="6"> 6-band</label></div>' +
    '<div class="band-row" id="band-selects"></div>' +
    '<p class="calc-result" id="resistor-result" role="status">Loading calculator.</p>' +
    '<p>4-band is two digits, a multiplier, and a tolerance. 5-band adds a third digit. 6-band adds a temperature coefficient in ppm per °C. The default 4-band set, brown-black-red-gold, is 1 kΩ ±5%.</p></form>' +
    '<h2>Digit and multiplier colors</h2>' +
    table(['Color', 'Digit', 'Multiplier'], colorRows.concat([
      [swatch('gold', '#d4a017', '#1b1404'), '—', '×0.1'],
      [swatch('silver', '#c5d0da', '#1b1404'), '—', '×0.01']
    ])) +
    '<h2>Tolerance</h2>' + table(['Color', 'Tolerance'], tolRows) +
    '<h2>Sixth band, temperature coefficient</h2>' +
    table(['Color', 'ppm/°C'], calc.TEMPCO.map(function (c) {
      return [swatch(c.name, c.hex, c.fg), String(c.ppm)];
    })) +
    '<h2>E12 and E24</h2>' +
    '<p>Standard values repeat every decade. A 4.7 kΩ part is the same mantissas as 47 Ω and 470 kΩ. E12 is the everyday 10% series. E24 fills the gaps and is the usual 5% and 1% drawer.</p>' +
    '<p><strong>E12:</strong> ' + e12 + '</p>' +
    '<p><strong>E24 adds:</strong> ' + e24extra + '</p>' +
    '<p>If the calculator’s ideal value is not in the drawer, use the nearest E12 or E24 it names, then recompute the current.</p>'
});

const capCodes = [
  ['100', '10 pF'],
  ['220', '22 pF'],
  ['102', '1 nF'],
  ['103', '10 nF'],
  ['104', '100 nF (0.1 µF)'],
  ['105', '1 µF'],
  ['224', '220 nF'],
  ['474', '470 nF']
];

const capacitorPage = page({
  href: '/learn/reference/capacitors.html',
  title: 'Capacitor codes',
  body: '<p class="lede">A three-digit ceramic code is two significant digits and a multiplier, in picofarads. 104 means 10 followed by four zeros: 100,000 pF, which is 100 nF, which is 0.1 µF. A trailing letter is the tolerance. J is ±5%, K is ±10%, M is ±20%.</p>' +
    '<form class="calc" id="cap-calc"><h2>Code reader</h2>' +
    '<label>Marking <input id="cap-code" value="104" maxlength="8" autocomplete="off" spellcheck="false"></label>' +
    '<p class="calc-result" id="cap-result" role="status">100 nF · 0.1 µF · 100000 pF</p>' +
    '<p>A multiplier digit of 8 means ×0.01, and 9 means ×0.1. Those show up on values under 10 pF.</p></form>' +
    '<h2>Common codes</h2>' + table(['Code', 'Value'], capCodes) +
    '<h2>Ceramic, electrolytic, tantalum</h2>' +
    table(['', 'Ceramic', 'Aluminum electrolytic', 'Tantalum'], [
      ['Polarity', 'None. Either way.', 'Polarized. The stripe marks the negative lead.', 'Polarized. On a dipped bead the bar usually marks the positive lead. That is the opposite of the aluminum stripe.'],
      ['Where it shines', 'Decoupling and timing. C0G/NP0 stays put. X7R is the everyday dielectric and loses capacitance as DC bias and heat rise.', 'Bulk energy on a supply. Large capacitance in a big can.', 'Large capacitance in a small body, with lower series resistance than a similar aluminum can.'],
      ['What hurts it', 'Class II parts (X7R, Y5V) are not precision timing parts. Y5V swings wildly with temperature.', 'Reverse voltage, overvoltage, and old age. They dry out and can vent.', 'Reverse voltage, spikes, and running near the rated voltage. They fail short and can burn. A common habit is to use them at half the rated voltage or less.'],
      ['Beginner default', '0.1 µF ceramic across a chip’s supply pins.', 'Tens or hundreds of microfarads on a regulator output, stripe to ground.', 'Skip them until a datasheet asks. A ceramic plus an aluminum electrolytic covers most breadboards.']
    ])
});

const formulaPage = page({
  href: '/learn/reference/formulas.html',
  title: 'Formula cheat sheet',
  body: '<p class="lede">The same four quantities, written so the unknown sits alone. Units are volts, amps, ohms, and watts unless a prefix is still attached.</p>' +
    '<div class="pinout"><svg viewBox="0 0 420 220" role="img" aria-label="Ohm law and power formulas arranged around the center."><style>text{font-family:ui-monospace,ui-monospace,monospace;font-size:18px;fill:#f7f9fb}</style>' +
    '<circle cx="210" cy="110" r="46" fill="#0c1624" stroke="#e4b53c" stroke-width="2"/>' +
    '<text x="210" y="106" text-anchor="middle">V I</text><text x="210" y="126" text-anchor="middle">R P</text>' +
    '<text x="210" y="28" text-anchor="middle">V = I R</text>' +
    '<text x="210" y="204" text-anchor="middle">R = V / I</text>' +
    '<text x="78" y="114" text-anchor="middle">I = V / R</text>' +
    '<text x="342" y="114" text-anchor="middle">P = I V</text>' +
    '</svg></div>' +
    '<ul class="formulas">' +
    '<li><span class="eq">P = I V = I² R = V² / R</span><span class="what">Power, three ways</span></li>' +
    '<li><span class="eq">Rseries = R1 + R2 + …</span><span class="what">One current, voltages add</span></li>' +
    '<li><span class="eq">1/Rparallel = 1/R1 + 1/R2 + …</span><span class="what">One voltage, currents add</span></li>' +
    '<li><span class="eq">Rparallel = R1 R2 / (R1 + R2)</span><span class="what">Two resistors only</span></li>' +
    '<li><span class="eq">Vout = Vin × R2 / (R1 + R2)</span><span class="what">R2 is the bottom resistor. Unloaded.</span></li>' +
    '<li><span class="eq">τ = R C</span><span class="what">Seconds, with ohms and farads. About 63% in one τ.</span></li>' +
    '<li><span class="eq">R = (Vsupply − Vf) / If</span><span class="what">LED series resistor</span></li>' +
    '</ul>' +
    '<p>Worked examples of each one live in the <a href="/learn/">crash course</a>. This page is the lookup.</p>'
});

const parts = [
  card('ne555', '555 timer',
    dip('555 timer DIP-8, pin 1 at the notch, left side top to bottom.', [
      ['GND', 'VCC'],
      ['TRIG', 'DISCH'],
      ['OUT', 'THRES'],
      ['RESET', 'CTRL']
    ]),
    [
      'Bipolar NE555 or LM555: supply about 4.5 V to 16 V. Output on the order of 200 mA peak. That rating is a maximum, not an LED current.',
      'CMOS versions (TLC555 and similar) run from lower voltage, draw less, and cannot drive a heavy load. Do not mix the numbers up.',
      'Pin 4, reset, is active-low. Tie it high if you are not using it. Pin 5, control, usually gets a 10 nF capacitor to ground and is otherwise left alone.',
      'Inside, the thresholds sit near one third and two thirds of VCC. The formulas below already include that.'
    ],
    'Astable blink: RA from VCC to pin 7, RB from pin 7 to pins 2 and 6 tied together, C from that node to ground, pin 1 ground, pin 8 VCC. Monostable: a resistor from VCC to pins 6 and 7, a capacitor from that node to ground, and a falling edge on pin 2.',
    'https://www.ti.com/product/NE555',
    'Texas Instruments NE555') +
  '<form class="calc" id="astable-calc"><h2>Astable frequency</h2>' +
  '<div class="field-row"><label>RA (kΩ) <input id="astable-ra" type="number" min="0" step="any" value="10"></label>' +
  '<label>RB (kΩ) <input id="astable-rb" type="number" min="0" step="any" value="10"></label>' +
  '<label>C (µF) <input id="astable-c" type="number" min="0" step="any" value="0.1"></label></div>' +
  '<p>f ≈ 1.44 / ((RA + 2 RB) C). High time is ln(2) × (RA + RB) × C. Low time is ln(2) × RB × C. The 1.44 is 1 / ln(2), rounded. This calculator uses ln(2), so 10 kΩ, 10 kΩ, and 0.1 µF is about 481 Hz, not the rounded 480.</p>' +
  '<p class="calc-result" id="astable-result" role="status"></p></form>' +
  '<form class="calc" id="mono-calc"><h2>Monostable pulse</h2>' +
  '<div class="field-row"><label>R (kΩ) <input id="mono-r" type="number" min="0" step="any" value="10"></label>' +
  '<label>C (µF) <input id="mono-c" type="number" min="0" step="any" value="100"></label></div>' +
  '<p>Pulse width ≈ 1.1 R C, from the trigger until the capacitor reaches two thirds of VCC.</p>' +
  '<p class="calc-result" id="mono-result" role="status"></p></form>',

  card('lm7805', 'LM7805 and the 78xx family',
    threePin('7805 TO-220, printed face toward you, leads pointing down: input, ground, output. The metal tab is ground.', ['IN', 'GND', 'OUT'], 'tab is GND'),
    [
      'Fixed positive regulators. 7805 is 5 V. The same family is commonly sold as 6, 8, 9, 12, and 15 V parts. The last two digits are the voltage.',
      'Dropout is about 2 V. A 7805 wants roughly 7 V or more at the input. More input voltage becomes heat: (Vin − Vout) × Iout.',
      'TO-220, writing toward you, leads down: input, ground, output. The tab is ground and can bolt to a grounded heatsink.',
      'A 79xx part is the negative twin. Its pin order is not the same. Do not mirror a 7805 layout onto a 7905.'
    ],
    'A ceramic of about 0.1 µF to 0.33 µF from input to ground and from output to ground, at the pins. Add a larger electrolytic on the output if the load is a board away from the regulator. Do not omit the input capacitor when the source leads are long.',
    'https://www.ti.com/product/LM7805',
    'Texas Instruments LM7805'),

  card('lm317', 'LM317 adjustable regulator',
    threePin('LM317 TO-220, printed face toward you, leads pointing down: adjust, output, input. The metal tab is the output, not ground.', ['ADJ', 'OUT', 'IN'], 'tab is OUT'),
    [
      'Vout ≈ 1.25 × (1 + R2 / R1). The 1.25 V sits between the output pin and the adjust pin.',
      'R1 connects from output to adjust. R2 connects from adjust to ground. A 240 Ω R1 is a common choice because it draws about 5 mA.',
      'The classic part wants a few milliamps of load to stay in regulation. Headroom is about 3 V.',
      'TO-220, tab toward you, leads down: adjust, output, input. The tab is the output. Bolting it to the grounded chassis of a 7805 will short the output.'
    ],
    'Input capacitor to ground, output capacitor to ground, R1 from out to adjust, R2 from adjust to ground. A protection diode across the regulator is in the datasheet for the case where the output capacitor is large and the input is shorted. Read that section before you copy a high-energy supply.',
    'https://www.ti.com/product/LM317',
    'Texas Instruments LM317'),

  card('lm358', 'LM358 dual op-amp',
    dip('LM358 DIP-8 pinout.', [
      ['OUT 1', 'V+'],
      ['IN 1−', 'OUT 2'],
      ['IN 1+', 'IN 2−'],
      ['V−', 'IN 2+']
    ]),
    [
      'Two op-amps in one DIP. Single supply from a few volts up to about 30 V, or a split supply.',
      'The input range includes the negative rail, which is ground on a single supply. The output does not reach the positive rail. Leave a volt or more of headroom.',
      'Gain-bandwidth is about 1 MHz. It is a slow, friendly part, not a video amplifier and not a rail-to-rail CMOS op-amp.',
      'Unused amplifiers should be wired as followers with the positive input at a mid-rail voltage, not left floating.'
    ],
    'Non-inverting gain: signal into IN+, a resistor from IN− to ground, and a feedback resistor from OUT to IN−. Gain is 1 + Rf / Rg. For a light buffer, tie IN− to OUT and put the signal on IN+.',
    'https://www.ti.com/product/LM358',
    'Texas Instruments LM358'),

  card('bjt', '2N3904, 2N3906, and 2N2222',
    threePin('TO-92 transistor, flat face toward you, leads down. 2N3904 and 2N3906 are emitter, base, collector in that order. Confirm a 2N2222 against its own drawing.', ['E', 'B', 'C'], 'flat toward you'),
    [
      '2N3904 is a small NPN. About 40 V and 200 mA. TO-92, flat toward you, leads down: emitter, base, collector.',
      '2N3906 is the PNP complement, same package and the same lead order. Currents and voltages are mirrored: emitter toward the positive rail for a high-side switch.',
      '2N2222A is a heftier NPN, about 40 V and several hundred milliamps, up to about 800 mA on the A part. The metal-can pinout is not the plastic TO-92 pinout. Read the bag.',
      'For a saturated NPN switch, plan base current around a tenth of the collector current, and always use a base resistor. The course unit walks through the arithmetic.'
    ],
    'Low-side NPN: emitter to ground, load and its resistor on the collector, base resistor from the logic pin. PNP high-side: emitter to the positive rail, load from collector to ground, base pulled up to the rail and driven down through a resistor. A coil still gets a flyback diode.',
    'https://www.onsemi.com/pdf/datasheet/2n3904-d.pdf',
    'onsemi 2N3904 datasheet'),

  card('irlz44n', 'IRLZ44N logic-level MOSFET',
    threePin('IRLZ44N TO-220, printed face toward you, leads pointing down: gate, drain, source. The metal tab is the drain.', ['G', 'D', 'S'], 'tab is drain'),
    [
      'N-channel MOSFET meant to turn fully on from 4 V to 5 V on the gate, unlike older parts that want 10 V.',
      'The voltage rating is 55 V. The headline current is tens of amps and assumes a heatsink. On a breadboard the limit is heat and the thin wires, not the front-page current.',
      'On resistance is a few tens of milliohms once the gate is up. TO-220, tab toward you, leads down: gate, drain, source. The metal tab is the drain.',
      'The gate is a capacitor. A floating gate turns the MOSFET into a random switch. Static can puncture it.'
    ],
    'Low-side switch: source to ground, load between the positive rail and the drain, 100 Ω to 220 Ω between the GPIO and the gate, and about 100 kΩ from gate to source so it stays off while the pin boots. Inductive loads still need a flyback diode across the load. A 3.3 V GPIO is in the logic-level range. Check the datasheet curve before you trust a heavy load at 3.3 V.',
    'https://www.infineon.com/part/IRLZ44N',
    'Infineon IRLZ44N'),

  card('diodes', '1N4007 and 1N4148',
    '<div class="pinout"><svg viewBox="0 0 420 80" role="img" aria-label="Axial diode. The band marks the cathode."><style>text{font-family:ui-sans-serif,system-ui,sans-serif;font-size:20px;fill:#e8eef4}</style><line x1="40" y1="36" x2="150" y2="36" stroke="#d5dee8" stroke-width="2"/><rect x="150" y="18" width="120" height="36" rx="18" fill="#0c1624" stroke="#e4b53c" stroke-width="2"/><rect x="236" y="22" width="18" height="28" fill="#e4b53c"/><line x1="270" y1="36" x2="380" y2="36" stroke="#d5dee8" stroke-width="2"/><text x="180" y="70">anode</text><text x="250" y="70">cathode</text></svg></div>',
    [
      '1N4007 is a 1 A rectifier rated 1000 V. It is slow. Use it for mains-frequency rectifiers and for relay coils. It is a poor choice across a fast PWM motor.',
      '1N4148 is a small-signal switch, about 100 V and about 200 mA, fast enough for logic edges and small coils.',
      'On both, the painted band is the cathode, the end that current leaves when the diode is forward.',
      'Neither one is an LED, and neither one sets its own current. The circuit around it does.'
    ],
    'Flyback: cathode to the positive supply, anode to the switched side of the coil, so the diode is reverse-biased while the coil is on. A bridge rectifier uses four 1N4007s if the current is under an amp and the frequency is the wall. For a signal clamp, use the 1N4148.',
    'https://www.onsemi.com/pdf/datasheet/1n4001-d.pdf',
    'onsemi 1N4001–1N4007 family'),

  card('74hc595', '74HC595 shift register',
    dip('74HC595 DIP-16 pinout.', [
      ['QB', 'VCC'],
      ['QC', 'QA'],
      ['QD', 'SER'],
      ['QE', 'OE'],
      ['QF', 'RCLK'],
      ['QG', 'SRCLK'],
      ['QH', 'SRCLR'],
      ['GND', "QH'"]
    ]),
    [
      'Eight outputs from three pins: serial data (SER), shift clock (SRCLK), and latch clock (RCLK).',
      'OE is output enable, active low. Tie it low to let the outputs speak. SRCLR is an active-low clear. Tie it high unless you want a reset.',
      'HC parts are happy from about 2 V to 6 V. A chip powered at 5 V outputs 5 V. Do not feed that into a 3.3 V ESP32 pin. Power the 595 at 3.3 V if it only talks to a 3.3 V board.',
      'Each output is a logic pin, a few milliamps continuous. LED plus resistor, yes. Motor, no. QH\' is the overflow bit for the next chip’s SER pin.'
    ],
    'Shift eight bits in on SRCLK, then pulse RCLK to copy them to the pins. Daisy-chain QH\' to the next SER and share the two clocks. Put 0.1 µF across VCC and GND.',
    'https://www.ti.com/product/SN74HC595',
    'Texas Instruments SN74HC595'),

  card('uln2003', 'ULN2003 Darlington array',
    dip('ULN2003A DIP-16. Inputs on the left, outputs on the right, COM at pin 9.', [
      ['IN1', 'OUT1'],
      ['IN2', 'OUT2'],
      ['IN3', 'OUT3'],
      ['IN4', 'OUT4'],
      ['IN5', 'OUT5'],
      ['IN6', 'OUT6'],
      ['IN7', 'OUT7'],
      ['GND', 'COM']
    ]),
    [
      'Seven switches that only sink. A high input connects that output pin to ground through a Darlington pair. They do not source current.',
      'Pin 9, COM, is the common cathode of the internal flyback diodes. Tie it to the positive of the load supply, not to logic 5 V unless that is also the load supply.',
      'A single channel is often quoted around half an amp. The package cannot do that on all seven at once. Heat is the real budget.',
      'The input resistor is aimed at 5 V logic. At 3.3 V a light relay may still click, and a heavy one may not. This is not a logic-level MOSFET.'
    ],
    'Relay or solenoid from the positive rail to an output pin, COM to that same positive rail, input from a GPIO. The load’s other side is not ground. The chip is the ground path.',
    'https://www.ti.com/product/ULN2003A',
    'Texas Instruments ULN2003A'),

  card('l293d', 'L293D motor driver',
    dip('L293D DIP-16 pinout. Four ground pins are the heatsink.', [
      ['1,2EN', 'VCC1'],
      ['1A', '4A'],
      ['1Y', '4Y'],
      ['GND', 'GND'],
      ['GND', 'GND'],
      ['2Y', '3Y'],
      ['2A', '3A'],
      ['VCC2', '3,4EN']
    ]),
    [
      'Two full H-bridges, so two DC motors, or one stepper if you treat the coils carefully. The D suffix includes clamp diodes. A plain L293 does not.',
      'VCC1 is the logic supply, 5 V. VCC2 is the motor supply, up to the datasheet limit near 36 V.',
      'Each channel is on the order of 600 mA. The chip drops roughly one and a half to two volts, so a motor sees less than VCC2.',
      'The four center pins are ground and they are how the DIP sheds heat. Solder them to copper if this leaves the breadboard.'
    ],
    'One motor on outputs 1Y and 2Y. Inputs 1A and 2A set the direction. Enable 1,2EN has to be high or the bridge is off. The other half, pins 9 through 15, is the second motor.',
    'https://www.ti.com/product/L293D',
    'Texas Instruments L293D'),

  card('l298n', 'L298N motor driver',
    '<div class="pinout"><svg viewBox="0 0 460 160" role="img" aria-label="Hobby L298N module screw terminals and logic pins, not the bare Multiwatt chip."><style>text{font-family:ui-sans-serif,system-ui,sans-serif;font-size:16px;fill:#e8eef4}</style><rect x="40" y="28" width="380" height="90" rx="8" fill="#0c1624" stroke="#e4b53c" stroke-width="2"/><text x="230" y="52" text-anchor="middle" fill="#e4b53c">L298N module</text><text x="70" y="88">motors</text><text x="150" y="88">IN1–IN4</text><text x="250" y="88">ENA ENB</text><text x="340" y="88">+5 V</text><text x="230" y="140" text-anchor="middle">Motor supply on the big screws. Logic is 5 V.</text></svg></div>',
    [
      'Dual full bridge with a higher current headline than the L293D, about 2 A per bridge if it is heatsinked. The drop is larger, often around 2 V, so motors run slow on a low supply.',
      'The bare chip does not include the flyback diodes. Modules add them. If you buy the chip alone, the diodes are your job.',
      'The common green module exposes IN1 through IN4, ENA, ENB, a motor supply screw, and a 5 V pin. A jumper enables an onboard regulator when the motor supply is roughly 7 V to 12 V.',
      'Pull that jumper if you supply 5 V yourself, or if the motor supply is higher than the little regulator can survive. Do not power the motor from the logic 5 V pin.'
    ],
    'ENA high and IN1/IN2 opposite each other spins one motor. Swap IN1 and IN2 to reverse. PWM on the enable pin is the usual speed control. The bare Multiwatt pinout is in the ST datasheet. This drawing is the module makers actually wire.',
    'https://www.st.com/en/motor-drivers/l298.html',
    'STMicroelectronics L298'),

  card('uno', 'Arduino Uno',
    '<div class="pinout"><svg viewBox="0 0 460 200" role="img" aria-label="Arduino Uno R3 logical pins. USB is at the bottom of this drawing."><style>text{font-family:ui-sans-serif,system-ui,sans-serif;font-size:16px;fill:#e8eef4}</style><rect x="120" y="16" width="220" height="150" rx="8" fill="#0c1624" stroke="#e4b53c" stroke-width="2"/><text x="24" y="36">D13 ~ LED</text><text x="24" y="54">D12</text><text x="24" y="72">D11 ~ MOSI</text><text x="24" y="90">D10 ~</text><text x="24" y="108">D9 ~</text><text x="24" y="126">D8</text><text x="24" y="144">D7 … D0 RX</text><text x="350" y="36">IOREF</text><text x="350" y="54">RST</text><text x="350" y="72">3.3 V out</text><text x="350" y="90">5 V</text><text x="350" y="108">GND</text><text x="350" y="126">VIN</text><text x="350" y="148">A0 … A5</text><text x="230" y="186" text-anchor="middle">USB</text></svg></div>',
    [
      'Classic Uno R3 is an ATmega328P at 5 V. Fourteen digital pins, six of them PWM: 3, 5, 6, 9, 10, and 11. Six analog inputs, A0 through A5.',
      'I2C is A4 (SDA) and A5 (SCL). SPI is 11 MOSI, 12 MISO, 13 SCK. Pin 10 is the usual chip-select for one device. Pin 13 also blinks the onboard LED.',
      'A pin’s absolute maximum is 40 mA. Stay at or under 20 mA, and at or under 10 mA for an LED. The 3.3 V pin is an output from the board, about 50 mA, not a place to inject 3.3 V.',
      'VIN wants about 7 V to 12 V into the onboard regulator. The barrel jack and VIN are the same raw input. USB is 5 V and should not meet a second 5 V supply by accident.'
    ],
    'LED and series resistor from a digital pin to ground, as in the last course unit. Open the same sketch in <a href="/ide.html">Aetherium</a> and choose Arduino Uno. Official pin drawing: the Arduino Uno R3 hardware page.',
    'https://docs.arduino.cc/hardware/uno-rev3',
    'Arduino Uno Rev3 documentation'),

  card('nano', 'Arduino Nano',
    '<p class="note-card">The classic Nano uses the same ATmega328P map as the Uno, on two long headers. A6 and A7, when they exist, are analog inputs only. A “Nano Every” or a “Nano ESP32” is a different board with a different pinout.</p>',
    [
      'Logical pins D0 through D13 and A0 through A5 match the Uno, including PWM and the SPI and I2C pins.',
      'A6 and A7 cannot be digital outputs. They have no internal pull-up you can switch on.',
      'The official classic Nano uses a mini-USB jack and runs at 5 V. Many clones use a CH340 USB chip instead of the FTDI part. The bootloader and the 5 V logic stay the same.',
      'There is usually no barrel jack. Supply 5 V on the 5 V pin only if you know the USB is not also feeding it, or use VIN with 7 V to 12 V.'
    ],
    'Treat it as a small Uno. The course LED sketch on pin 13 still lights the onboard LED. Confirm A6 and A7 on your silkscreen before you use them.',
    'https://docs.arduino.cc/hardware/nano',
    'Arduino Nano documentation'),

  card('esp32', 'ESP32 DevKit',
    '<p class="note-card">This card is the original ESP32, the one on a DevKitC, not an S2, S3, or C3. Those parts reuse GPIO numbers for different jobs. If the silk and this list disagree, the silk and the Espressif page for that module win.</p>',
    [
      'GPIO is 3.3 V only. A 5 V Uno pin into an ESP32 GPIO can damage the chip. The 5 V pin on the DevKit is the USB supply, not a GPIO voltage.',
      'Do not use GPIO 6 through 11. They are wired to the flash. GPIO 34, 35, 36, and 39 are input only and have no internal pull-up.',
      'Strapping pins change boot behavior: GPIO 0 low enters the download mode, and GPIO 2, 12, and 15 also get sampled at reset. Leave them alone until you have read the strapping table.',
      'Comfortable inputs and outputs for ordinary wiring: 4, 13, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33. ADC2 (several of the higher GPIOs) misbehaves while Wi-Fi is on. Prefer ADC1 for analog.',
      'Many DevKit boards put an LED on GPIO 2. Many do not. The course sketch says so.'
    ],
    'Red LED and 220 Ω from a safe GPIO to ground, as calculated in the Arduino unit for a 3.3 V pin. In <a href="/ide.html">Aetherium</a> choose ESP32 DevKit V1. Do not power a motor from a GPIO. Use the MOSFET or a driver card above, with a common ground.',
    'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/index.html',
    'Espressif ESP32-DevKitC')
].join('\n');

const partsPage = page({
  href: '/learn/reference/parts.html',
  title: 'Parts and pinouts',
  body: '<p class="lede">Original drawings and short specs for the parts that show up on a first bench. Packages differ by vendor and by suffix. The link on each card is the manufacturer’s page. Look at that drawing before you order a board.</p>' +
    '<ul class="how">' +
    ['555 timer', 'LM7805', 'LM317', 'LM358', 'Transistors', 'IRLZ44N', 'Diodes', '74HC595', 'ULN2003', 'L293D', 'L298N', 'Arduino Uno', 'Arduino Nano', 'ESP32'].map(function (name, i) {
      const ids = ['ne555', 'lm7805', 'lm317', 'lm358', 'bjt', 'irlz44n', 'diodes', '74hc595', 'uln2003', 'l293d', 'l298n', 'uno', 'nano', 'esp32'];
      return '<li><a href="#' + ids[i] + '">' + name + '</a></li>';
    }).join('') +
    '</ul>' + parts +
    '<p>Also see the <a href="https://www.onsemi.com/pdf/datasheet/2n3906-d.pdf">2N3906</a> and <a href="https://www.onsemi.com/pdf/datasheet/p2n2222a-d.pdf">P2N2222A</a> datasheets, and the <a href="https://www.onsemi.com/pdf/datasheet/1n914-d.pdf">1N914/1N4148</a> sheet, alongside the links on the cards. The ST <a href="https://www.st.com/en/power-management/l78.html">L78</a> family page covers the same 78xx regulators from the other major maker.</p>'
});

const awgGauges = [30, 28, 26, 24, 22, 20, 18, 16, 14, 12, 10];
const awgRows = awgGauges.map(function (n) {
  const d = calc.awgDiameterMm(n);
  const area = calc.awgAreaMm2(n);
  const amps = area * 3;
  return [
    String(n),
    (Math.round(d * 1000) / 1000) + ' mm',
    (Math.round(area * 100) / 100) + ' mm²',
    (Math.round(amps * 10) / 10) + ' A'
  ];
});

const workshopPage = page({
  href: '/learn/reference/workshop.html',
  title: 'Wire, prefixes, batteries, symbols',
  body: '<h2>Wire gauge</h2>' +
    '<p>American Wire Gauge diameters are a standard. The last column is not a code and not a fuse rating. It is area times 3 A per square millimetre, rounded, as a short chassis-lead guess. Bundled wire, insulation temperature, and the connector all fail sooner. A Dupont jumper is often 28 AWG and is a signal wire. House wiring follows the electrical code, which is a different table.</p>' +
    table(['AWG', 'Diameter', 'Area', 'Bench guess'], awgRows) +
    '<h2>SI prefixes</h2>' +
    table(['Prefix', 'Power', 'Example'], [
      ['p, pico', '10⁻¹²', '22 pF'],
      ['n, nano', '10⁻⁹', '100 nF = 0.1 µF'],
      ['µ, micro', '10⁻⁶', '10 µF'],
      ['m, milli', '10⁻³', '20 mA = 0.02 A'],
      ['k, kilo', '10³', '4.7 kΩ = 4700 Ω'],
      ['M, mega', '10⁶', '1 MΩ'],
      ['G, giga', '10⁹', 'rarely on a bench']
    ]) +
    '<p>The trap is the capacitor. 1 µF = 1,000 nF = 1,000,000 pF. A “104” ceramic is 100 nF, not 104 pF and not 104 µF.</p>' +
    '<h2>Battery voltages</h2>' +
    table(['Cell or pack', 'Nominal', 'Notes'], [
      ['Alkaline AAA, AA, C, D', '1.5 V', 'Tired near 1.0 V under load. Four AA cells are 6 V.'],
      ['NiMH cell', '1.2 V', 'A “1.5 V” shaped rechargeable is usually 1.2 V.'],
      ['Li-ion or LiPo cell', '3.6–3.7 V', 'Full is about 4.2 V. Stop near 3.0 V. A 2S pack is two cells, about 7.4 V nominal.'],
      ['LiFePO4 cell', '3.2 V', 'Full is about 3.6 V. Not the same charger as Li-ion.'],
      ['CR2032 coin', '3 V', 'A few milliamps. Not a motor battery.'],
      ['9 V alkaline rectangle', '9 V', 'Fine for a meter or a small circuit. Useless for a motor.'],
      ['Lead-acid “12 V”', '12.6 V rested', 'Six cells. A car battery can weld a wrench. It is not a beginner supply.'],
      ['USB', '5 V', 'Often limited near 0.5 A unless the port says otherwise.']
    ]) +
    '<h2>Schematic symbols</h2><div class="symbol-grid">' + symbols + '</div>' +
    '<p>The diode bar and the LED bar are the cathode. The NPN arrow points out. The PNP arrow points in. The MOSFET arrow here points out of the body, which is the N-channel convention used on these pages. Ground is the reference you clip the black meter lead to.</p>'
});

const indexPage = page({
  href: '/learn/reference/',
  title: 'Maker reference',
  banner: 'Darcy designed this handbook as part of the Learn curriculum. It is original reference writing, not an extract from the Kuphaldt textbooks. Those books are credited on the course units.',
  body: '<p class="lede">A lookup bench for the crash course: color codes, the formulas, pinouts, and the numbers you otherwise hunt for in the middle of a build. The calculators run in this browser. The tables print.</p>' +
    '<ul class="ref-grid">' +
    '<li><a class="ref-card" href="/learn/reference/resistors.html"><strong>Resistors</strong><span>4, 5, and 6-band calculator, plus E12 and E24.</span></a></li>' +
    '<li><a class="ref-card" href="/learn/reference/capacitors.html"><strong>Capacitors</strong><span>104 means 100 nF. Ceramic, electrolytic, tantalum.</span></a></li>' +
    '<li><a class="ref-card" href="/learn/reference/formulas.html"><strong>Formulas</strong><span>Ohm’s law, power, series and parallel, dividers, RC, LED resistor.</span></a></li>' +
    '<li><a class="ref-card" href="/learn/reference/parts.html"><strong>Parts</strong><span>555, regulators, op-amp, transistors, MOSFET, drivers, Uno, Nano, ESP32.</span></a></li>' +
    '<li><a class="ref-card" href="/learn/reference/workshop.html"><strong>Workshop</strong><span>Wire gauge, SI prefixes, batteries, schematic symbols.</span></a></li>' +
    '<li><a class="ref-card" href="/learn/"><strong>Back to the course</strong><span>Twelve units with worked problems.</span></a></li>' +
    '</ul>' +
    '<p><a href="/learn/credits.html">Credits and licenses</a> for the course texts. Part drawings on the reference pages are ours. The datasheet links go to the manufacturers.</p>'
});

const outDir = path.join(__dirname, '..', 'public', 'learn', 'reference');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), indexPage);
fs.writeFileSync(path.join(outDir, 'resistors.html'), resistorPage);
fs.writeFileSync(path.join(outDir, 'capacitors.html'), capacitorPage);
fs.writeFileSync(path.join(outDir, 'formulas.html'), formulaPage);
fs.writeFileSync(path.join(outDir, 'parts.html'), partsPage);
fs.writeFileSync(path.join(outDir, 'workshop.html'), workshopPage);

const sample = calc.resistorFromBands(4, ['brown', 'black', 'red', 'gold']);
if (!sample || Math.round(sample.ohms) !== 1000) {
  console.error('resistor check failed', sample);
  process.exit(1);
}
const cap = calc.parseCapCode('104');
if (!cap || cap.pf !== 100000) {
  console.error('cap check failed', cap);
  process.exit(1);
}
const astable = calc.astable555(10000, 10000, 1e-7);
const expectF = 1 / (Math.LN2 * 30000 * 1e-7);
if (!astable || Math.abs(astable.frequency - expectF) > 0.01) {
  console.error('555 check failed', astable, expectF);
  process.exit(1);
}
console.log('Wrote reference pages.');
