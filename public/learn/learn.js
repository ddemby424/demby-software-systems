/* Progress checkmarks for the electronics crash course.
   Stored only in this browser under dss-learn-progress. */
(function () {
  var KEY = 'dss-learn-progress';

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      var data = raw ? JSON.parse(raw) : {};
      if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
      return data;
    } catch (e) {
      return {};
    }
  }

  function save(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
  }

  function paintButtons() {
    var data = load();
    document.querySelectorAll('[data-complete]').forEach(function (btn) {
      var id = btn.getAttribute('data-complete');
      var on = !!data[id];
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.textContent = on ? 'Completed — click to undo' : 'Mark unit complete';
      document.querySelectorAll('[data-flag="' + id + '"]').forEach(function (el) {
        el.textContent = on ? 'Completed in this browser' : 'Not marked complete';
      });
    });
  }

  function paintIndex() {
    var data = load();
    var rows = document.querySelectorAll('[data-unit]');
    var done = 0;
    rows.forEach(function (row) {
      var id = row.getAttribute('data-unit');
      var on = !!data[id];
      row.classList.toggle('done', on);
      var state = row.querySelector('.unit-state');
      if (state) state.textContent = on ? 'Completed' : 'Not started';
      if (on) done += 1;
    });
    var count = document.getElementById('progress-count');
    if (count && rows.length) {
      count.textContent = done + ' of ' + rows.length + ' units marked complete in this browser.';
    }
  }

  document.querySelectorAll('[data-complete]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-complete');
      var data = load();
      if (data[id]) delete data[id];
      else data[id] = true;
      save(data);
      paintButtons();
      paintIndex();
    });
  });

  var clearBtn = document.getElementById('clear-progress');
  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      localStorage.removeItem(KEY);
      paintIndex();
    });
  }

  paintButtons();
  paintIndex();
})();
