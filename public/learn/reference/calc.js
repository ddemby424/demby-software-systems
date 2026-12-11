/* Pure helpers for the Learn reference calculators.
   Works in the browser (window.LearnCalc) and in Node. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LearnCalc = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var DIGIT_COLORS = [
    { name: 'black', digit: 0, mult: 1, hex: '#161616', fg: '#f7f9fb' },
    { name: 'brown', digit: 1, mult: 10, hex: '#6b3a1f', fg: '#f7f9fb' },
    { name: 'red', digit: 2, mult: 100, hex: '#c0392b', fg: '#f7f9fb' },
    { name: 'orange', digit: 3, mult: 1000, hex: '#e67e22', fg: '#1b1404' },
    { name: 'yellow', digit: 4, mult: 10000, hex: '#f1c40f', fg: '#1b1404' },
    { name: 'green', digit: 5, mult: 100000, hex: '#1e8449', fg: '#f7f9fb' },
    { name: 'blue', digit: 6, mult: 1000000, hex: '#2471a3', fg: '#f7f9fb' },
    { name: 'violet', digit: 7, mult: 10000000, hex: '#7d3c98', fg: '#f7f9fb' },
    { name: 'gray', digit: 8, mult: 100000000, hex: '#7f8c8d', fg: '#f7f9fb' },
    { name: 'white', digit: 9, mult: 1000000000, hex: '#f4f6f7', fg: '#1b1404' }
  ];

  var MULT_EXTRA = [
    { name: 'gold', mult: 0.1, hex: '#d4a017', fg: '#1b1404' },
    { name: 'silver', mult: 0.01, hex: '#c5d0da', fg: '#1b1404' }
  ];

  var TOLERANCE = [
    { name: 'brown', tol: 1, hex: '#6b3a1f', fg: '#f7f9fb' },
    { name: 'red', tol: 2, hex: '#c0392b', fg: '#f7f9fb' },
    { name: 'green', tol: 0.5, hex: '#1e8449', fg: '#f7f9fb' },
    { name: 'blue', tol: 0.25, hex: '#2471a3', fg: '#f7f9fb' },
    { name: 'violet', tol: 0.1, hex: '#7d3c98', fg: '#f7f9fb' },
    { name: 'gray', tol: 0.05, hex: '#7f8c8d', fg: '#f7f9fb' },
    { name: 'gold', tol: 5, hex: '#d4a017', fg: '#1b1404' },
    { name: 'silver', tol: 10, hex: '#c5d0da', fg: '#1b1404' }
  ];

  var TEMPCO = [
    { name: 'brown', ppm: 100, hex: '#6b3a1f', fg: '#f7f9fb' },
    { name: 'red', ppm: 50, hex: '#c0392b', fg: '#f7f9fb' },
    { name: 'orange', ppm: 15, hex: '#e67e22', fg: '#1b1404' },
    { name: 'yellow', ppm: 25, hex: '#f1c40f', fg: '#1b1404' },
    { name: 'blue', ppm: 10, hex: '#2471a3', fg: '#f7f9fb' },
    { name: 'violet', ppm: 5, hex: '#7d3c98', fg: '#f7f9fb' }
  ];

  var E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];
  var E24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];

  function findColor(list, name) {
    for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
    return null;
  }

  function formatOhms(ohms) {
    if (!isFinite(ohms)) return '—';
    var abs = Math.abs(ohms);
    var n;
    var unit;
    if (abs >= 1e6) { n = ohms / 1e6; unit = 'MΩ'; }
    else if (abs >= 1e3) { n = ohms / 1e3; unit = 'kΩ'; }
    else { n = ohms; unit = 'Ω'; }
    var rounded = Math.round(n * 100) / 100;
    var text = String(rounded);
    return text + ' ' + unit;
  }

  function resistorFromBands(count, names) {
    var digits = [];
    var i;
    var digitCount = count === 4 ? 2 : 3;
    for (i = 0; i < digitCount; i++) {
      var d = findColor(DIGIT_COLORS, names[i]);
      if (!d) return null;
      digits.push(d.digit);
    }
    var mult = findColor(DIGIT_COLORS, names[digitCount]) || findColor(MULT_EXTRA, names[digitCount]);
    if (!mult || mult.mult == null) return null;
    var tol = findColor(TOLERANCE, names[digitCount + 1]);
    if (!tol) return null;
    var value = Number(digits.join('')) * mult.mult;
    var result = {
      ohms: value,
      tolerance: tol.tol,
      text: formatOhms(value),
      min: value * (1 - tol.tol / 100),
      max: value * (1 + tol.tol / 100)
    };
    if (count === 6) {
      var tc = findColor(TEMPCO, names[5]);
      if (!tc) return null;
      result.ppm = tc.ppm;
    }
    result.e12 = closestSeries(value, E12);
    result.e24 = closestSeries(value, E24);
    return result;
  }

  function closestSeries(ohms, series) {
    if (!(ohms > 0)) return null;
    var exp = Math.floor(Math.log10(ohms));
    var scaled = ohms / Math.pow(10, exp) * 10;
    var best = series[0];
    var bestErr = Infinity;
    series.forEach(function (v) {
      var err = Math.abs(Math.log(v) - Math.log(scaled));
      if (err < bestErr) { best = v; bestErr = err; }
    });
    return best * Math.pow(10, exp - 1);
  }

  function parseCapCode(raw) {
    var text = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
    var match = text.match(/^(\d)(\d)(\d)([A-Z])?$/);
    if (!match) return null;
    var significant = Number(match[1] + match[2]);
    var multDigit = Number(match[3]);
    var factor;
    if (multDigit <= 5) factor = Math.pow(10, multDigit);
    else if (multDigit === 8) factor = 0.01;
    else if (multDigit === 9) factor = 0.1;
    else return null;
    var pf = significant * factor;
    var letters = { F: 1, G: 2, J: 5, K: 10, M: 20, Z: 80 };
    return {
      pf: pf,
      tolerance: match[4] ? letters[match[4]] : null,
      letter: match[4] || '',
      text: formatCap(pf)
    };
  }

  function formatCap(pf) {
    var uf = pf / 1e6;
    var nf = pf / 1e3;
    var parts = [];
    if (pf >= 1e6) parts.push(trim(uf) + ' µF');
    if (pf >= 1e3) parts.push(trim(nf) + ' nF');
    parts.push(trim(pf) + ' pF');
    var seen = {};
    return parts.filter(function (p) {
      if (seen[p]) return false;
      seen[p] = true;
      return true;
    }).join(' · ');
  }

  function trim(n) {
    var rounded = Math.round(n * 1000) / 1000;
    return String(rounded);
  }

  function astable555(raOhms, rbOhms, cFarads) {
    if (!(raOhms >= 0) || !(rbOhms > 0) || !(cFarads > 0)) return null;
    var high = Math.LN2 * (raOhms + rbOhms) * cFarads;
    var low = Math.LN2 * rbOhms * cFarads;
    var period = high + low;
    return {
      high: high,
      low: low,
      period: period,
      frequency: 1 / period,
      duty: high / period
    };
  }

  function monostable555(rOhms, cFarads) {
    if (!(rOhms > 0) || !(cFarads > 0)) return null;
    return { seconds: 1.1 * rOhms * cFarads };
  }

  function awgDiameterMm(n) {
    return 0.127 * Math.pow(92, (36 - n) / 39);
  }

  function awgAreaMm2(n) {
    var r = awgDiameterMm(n) / 2;
    return Math.PI * r * r;
  }

  return {
    DIGIT_COLORS: DIGIT_COLORS,
    MULT_EXTRA: MULT_EXTRA,
    TOLERANCE: TOLERANCE,
    TEMPCO: TEMPCO,
    E12: E12,
    E24: E24,
    formatOhms: formatOhms,
    resistorFromBands: resistorFromBands,
    parseCapCode: parseCapCode,
    astable555: astable555,
    monostable555: monostable555,
    awgDiameterMm: awgDiameterMm,
    awgAreaMm2: awgAreaMm2,
    closestSeries: closestSeries
  };
});
