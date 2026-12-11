/* Wires the reference calculators. Tables on the page work without this file. */
(function () {
  var C = window.LearnCalc;
  if (!C) return;

  function text(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function bandSelect(list, name, selected) {
    var html = '<label class="band-field">' + name + '<select data-band>';
    list.forEach(function (item) {
      var on = item.name === selected ? ' selected' : '';
      html += '<option value="' + item.name + '"' + on +
        ' data-bg="' + item.hex + '" data-fg="' + item.fg + '">' + item.name + '</option>';
    });
    return html + '</select></label>';
  }

  function paintSelect(sel) {
    var opt = sel.options[sel.selectedIndex];
    if (!opt) return;
    sel.style.background = opt.getAttribute('data-bg') || '#0c1624';
    sel.style.color = opt.getAttribute('data-fg') || '#e8eef4';
    sel.style.borderColor = 'rgba(228,181,60,0.45)';
  }

  var resistorForm = document.getElementById('resistor-calc');
  if (resistorForm) {
    var host = document.getElementById('band-selects');
    var countInputs = resistorForm.querySelectorAll('input[name="bands"]');

    function defaults(count) {
      if (count === 4) return ['brown', 'black', 'red', 'gold'];
      if (count === 5) return ['brown', 'black', 'black', 'brown', 'brown'];
      return ['brown', 'black', 'black', 'brown', 'brown', 'brown'];
    }

    function renderBands() {
      var count = Number(resistorForm.querySelector('input[name="bands"]:checked').value);
      var chosen = defaults(count);
      var labels = count === 4
        ? ['1st digit', '2nd digit', 'Multiplier', 'Tolerance']
        : ['1st digit', '2nd digit', '3rd digit', 'Multiplier', 'Tolerance'];
      if (count === 6) labels.push('Tempco');
      var html = '';
      labels.forEach(function (label, i) {
        var list = DIGIT_LIST;
        if (label === 'Multiplier') list = C.DIGIT_COLORS.concat(C.MULT_EXTRA);
        if (label === 'Tolerance') list = C.TOLERANCE;
        if (label === 'Tempco') list = C.TEMPCO;
        html += bandSelect(list, label, chosen[i]);
      });
      host.innerHTML = html;
      host.querySelectorAll('select').forEach(function (sel) {
        paintSelect(sel);
        sel.addEventListener('change', function () {
          paintSelect(sel);
          updateResistor();
        });
      });
      updateResistor();
    }

    var DIGIT_LIST = C.DIGIT_COLORS;

    function updateResistor() {
      var count = Number(resistorForm.querySelector('input[name="bands"]:checked').value);
      var names = [];
      host.querySelectorAll('select').forEach(function (sel) { names.push(sel.value); });
      var result = C.resistorFromBands(count, names);
      if (!result) {
        text('resistor-result', 'That combination is not a standard band set.');
        return;
      }
      var line = result.text + ' ±' + result.tolerance + '% (' +
        C.formatOhms(result.min) + ' to ' + C.formatOhms(result.max) + ')';
      if (result.ppm) line += ', ' + result.ppm + ' ppm/°C';
      line += '. Nearest E12 ' + C.formatOhms(result.e12) + ', nearest E24 ' + C.formatOhms(result.e24) + '.';
      text('resistor-result', line);
    }

    countInputs.forEach(function (input) {
      input.addEventListener('change', renderBands);
    });
    renderBands();
  }

  var capInput = document.getElementById('cap-code');
  if (capInput) {
    function updateCap() {
      var parsed = C.parseCapCode(capInput.value);
      if (!parsed) {
        text('cap-result', 'Use a 3-digit code, optional letter. 104 is 10 followed by 4 zeros, in pF.');
        return;
      }
      var line = parsed.text;
      if (parsed.tolerance) line += ' ±' + parsed.tolerance + '%';
      text('cap-result', line);
    }
    capInput.addEventListener('input', updateCap);
    updateCap();
  }

  function num(id) {
    var el = document.getElementById(id);
    return el ? Number(el.value) : NaN;
  }

  function formatSeconds(s) {
    if (s >= 1) return (Math.round(s * 1000) / 1000) + ' s';
    if (s >= 1e-3) return (Math.round(s * 1e6) / 1e3) + ' ms';
    return (Math.round(s * 1e9) / 1e3) + ' µs';
  }

  var astableIds = ['astable-ra', 'astable-rb', 'astable-c'];
  if (document.getElementById('astable-result')) {
    function updateAstable() {
      var ra = num('astable-ra') * 1000;
      var rb = num('astable-rb') * 1000;
      var c = num('astable-c') * 1e-6;
      var result = C.astable555(ra, rb, c);
      if (!result || !isFinite(result.frequency)) {
        text('astable-result', 'RB and C have to be greater than zero.');
        return;
      }
      var duty = Math.round(result.duty * 1000) / 10;
      text('astable-result',
        (Math.round(result.frequency * 100) / 100) + ' Hz, high ' +
        formatSeconds(result.high) + ', low ' + formatSeconds(result.low) +
        ', high-time fraction ' + duty + '%. The simple astable stays above 50% high unless you add a diode across RB.');
    }
    astableIds.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', updateAstable);
    });
    updateAstable();
  }

  if (document.getElementById('mono-result')) {
    function updateMono() {
      var r = num('mono-r') * 1000;
      var c = num('mono-c') * 1e-6;
      var result = C.monostable555(r, c);
      if (!result) {
        text('mono-result', 'R and C have to be greater than zero.');
        return;
      }
      text('mono-result', 'Pulse width ' + formatSeconds(result.seconds) + '.');
    }
    ['mono-r', 'mono-c'].forEach(function (id) {
      document.getElementById(id).addEventListener('input', updateMono);
    });
    updateMono();
  }
})();
