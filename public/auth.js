/* Sign-in. Clerk loads only when both keys are configured. Otherwise the button stays hidden and the IDE opens. */
(function () {
  if (location.pathname === '/kids.html') return;

  function hideSignIn() {
    ['loginTriggerBtn', 'railSignIn'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.hidden = true;
    });
  }

  function setAuth(auth) {
    window.dssAuth = auth;
    var chip = document.getElementById('userStatus');
    if (chip && auth.label) {
      chip.hidden = false;
      chip.textContent = auth.label;
    }
  }

  fetch('/api/config').then(function (res) { return res.json(); }).then(function (cfg) {
    if (!cfg || !cfg.clerkPublishableKey) {
      hideSignIn();
      setAuth({ required: false, signedIn: true, signIn: function () {} });
      return;
    }
    ['loginTriggerBtn', 'railSignIn'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.hidden = false;
    });
    setAuth({
      required: true,
      signedIn: false,
      signIn: function () {}
    });
    import('https://cdn.jsdelivr.net/npm/@clerk/clerk-js@5/+esm').then(function (mod) {
      var clerk = new mod.Clerk(cfg.clerkPublishableKey);
      return clerk.load().then(function () {
        var name = clerk.user && (clerk.user.username || clerk.user.firstName || 'Signed in');
        setAuth({
          required: true,
          signedIn: !!clerk.user,
          label: name || '',
          signIn: function () { clerk.openSignIn(); }
        });
        var button = document.getElementById('loginTriggerBtn');
        if (button) button.textContent = clerk.user ? 'Account' : 'Sign in';
      });
    }).catch(function () {
      hideSignIn();
      setAuth({ required: false, signedIn: true, signIn: function () {} });
    });
  }).catch(function () {
    hideSignIn();
    setAuth({ required: false, signedIn: true, signIn: function () {} });
  });
})();
