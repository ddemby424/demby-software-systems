'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const test = require('node:test');

const root = path.join(__dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

const UNITS = [
  '01-safety.html',
  '02-ohm.html',
  '03-power.html',
  '04-series-parallel.html',
  '05-dividers.html',
  '06-kirchhoff.html',
  '07-capacitors.html',
  '08-inductors.html',
  '09-diodes.html',
  '10-transistors.html',
  '11-bench.html',
  '12-arduino.html'
];

test('Darcy is credited as course program designer, and Kuphaldt stays the source author', () => {
  const index = read('public/learn/index.html');
  const credits = read('public/learn/credits.html');
  const ref = read('public/learn/reference/index.html');
  const phrase = /Darcy Demby, Course Program Designer/;
  const byline = /Course program by <strong>Darcy Demby, Course Program Designer<\/strong>, DembySoftwareSystems\./;
  const denial = /not by Darcy|Darcy did not|did not write|not the author of the source|not an extract from the Kuphaldt/i;
  assert.match(index, phrase);
  assert.match(credits, phrase);
  assert.match(ref, phrase);
  assert.match(index, /Darcy designed this course and chose what it teaches\./);
  assert.match(credits, /Darcy designed this course and chose what it teaches\./);
  assert.match(ref, /Darcy designed this handbook and chose what it covers\./);
  assert.match(index, /DembySoftwareSystems/);
  assert.match(index, /Tony R\. Kuphaldt/);
  assert.match(credits, /Copyright \(C\) 2000-2023, Tony R\. Kuphaldt/);
  assert.doesNotMatch(index, denial);
  assert.doesNotMatch(credits, denial);
  assert.doesNotMatch(ref, denial);
  UNITS.forEach((file) => {
    const html = read('public/learn/' + file);
    assert.match(html, phrase, file);
    assert.match(html, byline, file);
    assert.match(html, /Copyright \(C\) 2000-2023, Tony R\. Kuphaldt/, file);
    assert.match(html, /creativecommons\.org\/licenses\/by\/4\.0/, file);
    assert.match(html, /What changed/, file);
    assert.doesNotMatch(html, denial, file);
  });
  ['resistors.html', 'capacitors.html', 'formulas.html', 'parts.html', 'workshop.html'].forEach((file) => {
    const html = read('public/learn/reference/' + file);
    assert.match(html, byline, file);
    assert.doesNotMatch(html, denial, file);
  });
});

test('reference handbook is linked and the calculators match the formulas', () => {
  const calcApi = require('../public/learn/reference/calc');
  const index = read('public/learn/index.html');
  assert.match(index, /href="\/learn\/reference\/"/);
  assert.match(read('public/learn/reference/index.html'), /href="\/learn\/reference\/resistors.html"/);
  assert.match(read('public/learn/reference/resistors.html'), /id="resistor-calc"/);
  assert.match(read('public/learn/reference/capacitors.html'), /id="cap-code"/);
  assert.match(read('public/learn/reference/parts.html'), /id="astable-calc"/);
  assert.match(read('public/learn/reference/parts.html'), /id="ne555"/);
  assert.match(read('public/learn/reference/parts.html'), /IRLZ44N/);
  assert.match(read('public/learn/reference/parts.html'), /74HC595/);
  assert.match(read('public/learn/reference/parts.html'), /ULN2003/);
  assert.match(read('public/learn/reference/parts.html'), /L293D/);
  assert.match(read('public/learn/reference/parts.html'), /L298N/);
  assert.match(read('public/learn/reference/workshop.html'), /AWG/);
  assert.match(read('public/learn/reference/formulas.html'), /Vout = Vin/);

  const r = calcApi.resistorFromBands(4, ['brown', 'black', 'red', 'gold']);
  assert.equal(r.ohms, 1000);
  assert.equal(r.tolerance, 5);
  const five = calcApi.resistorFromBands(5, ['brown', 'black', 'black', 'red', 'brown']);
  assert.equal(five.ohms, 10000);
  assert.equal(five.tolerance, 1);
  const six = calcApi.resistorFromBands(6, ['brown', 'black', 'black', 'brown', 'brown', 'red']);
  assert.equal(six.ohms, 1000);
  assert.equal(six.ppm, 50);
  assert.equal(calcApi.parseCapCode('104').pf, 100000);
  assert.equal(calcApi.parseCapCode('104K').tolerance, 10);
  const tone = calcApi.astable555(10000, 10000, 1e-7);
  assert.ok(Math.abs(tone.frequency - (1 / (Math.LN2 * 0.003))) < 0.01);
  assert.ok(Math.abs(tone.duty - (2 / 3)) < 0.001);
  const pulse = calcApi.monostable555(10000, 100e-6);
  assert.ok(Math.abs(pulse.seconds - 1.1) < 0.001);
  const d20 = calcApi.awgDiameterMm(20);
  assert.ok(Math.abs(d20 - 0.812) < 0.01);

  const parts = read('public/learn/reference/parts.html');
  assert.match(parts, /https:\/\/www\.ti\.com\/product\/NE555/);
  assert.match(parts, /https:\/\/www\.ti\.com\/product\/LM7805/);
  assert.match(parts, /https:\/\/www\.ti\.com\/product\/LM317/);
  assert.match(parts, /https:\/\/docs\.arduino\.cc\/hardware\/uno-rev3/);
  assert.match(parts, /espressif\.com/);
  assert.doesNotMatch(parts, /NonCommercial|CC BY-NC/i);
});

test('Learn nav opens the course and the old coming-soon copy is gone', () => {
  const home = read('public/index.html');
  assert.match(home, /href="\/learn\/"/);
  assert.match(home, /Kids STEM Corner/);
  assert.match(home, /location\.replace\('\/learn\/'\)/);
  assert.doesNotMatch(home, /switchTab\('learn-tab'\)/);
  assert.doesNotMatch(home, /Fun projects and guided learning for young makers/);
  assert.match(home, /Electronics crash course/);
});

test('course index lists every unit, credits, and browser progress', () => {
  const index = read('public/learn/index.html');
  const js = read('public/learn/learn.js');
  UNITS.forEach((file) => {
    assert.ok(index.includes('/learn/' + file), 'index missing ' + file);
  });
  assert.match(index, /Credits and licenses/);
  assert.match(index, /data-unit="02-ohm"/);
  assert.match(index, /id="progress-count"/);
  assert.match(index, /id="clear-progress"/);
  assert.match(js, /dss-learn-progress/);
  assert.match(index, /pico\.min\.css/);
  assert.match(index, /theme\.css/);
  assert.match(index, /learn\.css/);
});

test('each unit has formulas or rules, worked problems, revealable answers, and CC BY credit', () => {
  UNITS.forEach((file) => {
    const html = read('public/learn/' + file);
    assert.match(html, /Worked problem 1/);
    assert.match(html, /Worked problem 3/);
    const reveals = html.match(/Show answer/g) || [];
    assert.ok(reveals.length >= 3, file + ' has ' + reveals.length + ' answers');
    assert.match(html, /<svg/);
    assert.match(html, /creativecommons\.org\/licenses\/by\/4\.0/);
    assert.match(html, /Kuphaldt/);
    assert.match(html, /data-complete="/);
    assert.match(html, /What changed/);
    assert.doesNotMatch(html, /CC BY-NC|NonCommercial|allaboutcircuits\.com/i);
  });
});

test('worked answers match the circuit arithmetic', () => {
  const ohm = read('public/learn/02-ohm.html');
  assert.ok(ohm.includes((9 / 470 * 1000).toFixed(1) + ' mA'));
  assert.ok(ohm.includes((12 / 2200 * 1000).toFixed(2) + ' mA'));
  assert.ok(ohm.includes('6.6 V'));
  assert.ok(ohm.includes('500 Ω'));

  const power = read('public/learn/03-power.html');
  assert.ok(power.includes((81 / 470).toFixed(3) + ' W'));
  assert.ok(power.includes((25 / 220).toFixed(3) + ' W'));

  const series = read('public/learn/04-series-parallel.html');
  assert.ok(series.includes((9 / 3200 * 1000).toFixed(2) + ' mA'));
  assert.ok(series.includes((9 / 3200 * 2200).toFixed(2) + ' V'));
  assert.ok(series.includes('3.20 kΩ'));

  const divider = read('public/learn/05-dividers.html');
  assert.ok(divider.includes((5 * 1.5 / 3.5).toFixed(2) + ' V'));

  const kvl = read('public/learn/06-kirchhoff.html');
  assert.ok(kvl.includes((0.024 * 180).toFixed(2) + ' V'));

  const rc = read('public/learn/07-capacitors.html');
  assert.ok(rc.includes(((1 - Math.exp(-1)) * 5).toFixed(2) + ' V'));
  assert.ok(rc.includes('0.1 s'));

  const diode = read('public/learn/09-diodes.html');
  assert.ok(diode.includes((3 / 330 * 1000).toFixed(2) + ' mA'));
  assert.ok(diode.includes('150 Ω'));

  const transistor = read('public/learn/10-transistors.html');
  assert.ok(transistor.includes((2.8 / 330 * 1000).toFixed(2) + ' mA'));
  assert.ok(transistor.includes('537.5 Ω'));

  const bench = read('public/learn/11-bench.html');
  assert.ok(bench.includes('7 mA'));

  const arduino = read('public/learn/12-arduino.html');
  assert.ok(arduino.includes((1.5 / 220 * 1000).toFixed(2) + ' mA'));
  assert.ok(arduino.includes('/ide.html'));
  assert.ok(arduino.includes('/#ide'));
  assert.match(arduino, /digitalWrite/);
});

test('credits name the CC BY sources and refuse NC material', () => {
  const credits = read('public/learn/credits.html');
  assert.match(credits, /Copyright \(C\) 2000-2023, Tony R\. Kuphaldt/);
  assert.match(credits, /2016-2026, Tony R\. Kuphaldt/);
  assert.match(credits, /https:\/\/www\.ibiblio\.org\/kuphaldt\/electricCircuits\//);
  assert.match(credits, /https:\/\/www\.ibiblio\.org\/kuphaldt\/socratic\/model\//);
  assert.match(credits, /creativecommons\.org\/licenses\/by\/4\.0/);
  assert.match(credits, /including commercial use/);
  assert.match(credits, /not a share-alike/);
  assert.match(credits, /MIT OpenCourseWare/);
  assert.match(credits, /All About Circuits pages were not copied/);
  assert.match(credits, /Design Science License/);
  assert.match(credits, /without any warranty/i);
  assert.match(credits, /What changed/);
});

test('learn pages stay on the PCB palette', () => {
  const banned = /#F2CC8F|#8B5A2B|#C29B6E|#A67C52|#4a3017|⚙/i;
  const files = ['public/learn/learn.css', 'public/learn/index.html', 'public/learn/credits.html']
    .concat(UNITS.map((f) => 'public/learn/' + f));
  files.forEach((rel) => {
    assert.doesNotMatch(read(rel), banned, rel);
  });
});

test('server serves the course index, a lesson, and credits', async () => {
  const port = 3771;
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: Object.assign({}, process.env, { PORT: String(port) }),
    stdio: 'ignore'
  });
  try {
    await new Promise((resolve, reject) => {
      const start = Date.now();
      const ping = () => {
        const req = http.get({ hostname: '127.0.0.1', port, path: '/learn/' }, (res) => {
          res.resume();
          resolve();
        });
        req.on('error', () => {
          if (Date.now() - start > 4000) reject(new Error('server did not start'));
          else setTimeout(ping, 80);
        });
      };
      ping();
    });

    const index = await get(port, '/learn/');
    assert.equal(index.status, 200);
    assert.match(index.body, /Electronics crash course/);
    assert.match(index.body, /02-ohm\.html/);

    const lesson = await get(port, '/learn/02-ohm.html');
    assert.equal(lesson.status, 200);
    assert.match(lesson.body, /Worked problem 1/);
    assert.match(lesson.body, /theme\.css/);

    const credits = await get(port, '/learn/credits.html');
    assert.equal(credits.status, 200);
    assert.match(credits.body, /CC BY 4\.0/);
    assert.match(credits.body, /Darcy Demby, Course Program Designer/);

    const ref = await get(port, '/learn/reference/');
    assert.equal(ref.status, 200);
    assert.match(ref.body, /Maker reference/);
    assert.match(ref.body, /Darcy Demby, Course Program Designer/);

    const resistors = await get(port, '/learn/reference/resistors.html');
    assert.equal(resistors.status, 200);
    assert.match(resistors.body, /E12/);

    const script = await get(port, '/learn/learn.js');
    assert.equal(script.status, 200);
    assert.match(script.body, /dss-learn-progress/);
  } finally {
    child.kill('SIGTERM');
  }
});

function get(port, urlPath) {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: '127.0.0.1', port, path: urlPath }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
  });
}
