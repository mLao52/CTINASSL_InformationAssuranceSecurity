(() => {
  const $ = (id) => document.getElementById(id);

  const profileBtn = $('profile-btn');
  const profileName = $('profile-name');
  const dialog = $('account-dialog');
  const closeBtn = $('account-close');

  const forms = {
    username: { form: $('username-form'), msg: $('username-msg'), btn: $('username-save') },
    email: { form: $('email-form'), msg: $('email-msg'), btn: $('email-save') },
    password: { form: $('password-form'), msg: $('password-msg'), btn: $('password-save') },
    delete: { form: $('delete-form'), msg: $('delete-msg'), btn: $('delete-save') },
  };

  function setMsg(el, text, ok = false) {
    el.textContent = text;
    el.className = ok ? 'form-ok' : 'form-error';
    el.hidden = !text;
  }

  function failText(status, data, fallback) {
    if (status === 423 || status === 429) {
      return `Locked. Try again in ${data.retryAfter || 30} seconds.`;
    }
    return data.error || fallback;
  }

  async function send(path, method, body) {
    const res = await fetch(`/api/auth${path}`, {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  function setProfile(user) {
    profileName.textContent = user.username || user.email;
  }

  function wire(name, { validate, request, onSuccess, fallback, confirmText }) {
    const { form, msg, btn } = forms[name];

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      setMsg(msg, '');

      const problem = validate();
      if (problem) return setMsg(msg, problem);
      if (confirmText && !confirm(confirmText)) return;

      btn.disabled = true;
      try {
        const { ok, status, data } = await request();
        if (ok) return onSuccess(data);
        setMsg(msg, failText(status, data, fallback));
      } catch {
        setMsg(msg, 'Could not reach the server. Try again.');
      } finally {
        btn.disabled = false;
      }
    });
  }

  wire('username', {
    fallback: 'Could not update username.',
    validate: () => {
      if (!$('new-username').value.trim()) return 'Enter a new username.';
      if (!$('username-password').value) return 'Enter your current password.';
      return '';
    },
    request: () =>
      send('/username', 'PATCH', {
        username: $('new-username').value.trim(),
        currentPassword: $('username-password').value,
      }),
    onSuccess: (data) => {
      setProfile(data.user);
      $('current-username').textContent = data.user.username;
      $('new-username').value = '';
      $('username-password').value = '';
      setMsg(forms.username.msg, 'Username updated.', true);
    },
  });

  wire('email', {
    fallback: 'Could not update email.',
    validate: () => {
      if (!$('new-email').value.trim()) return 'Enter a new email address.';
      if (!$('email-password').value) return 'Enter your current password.';
      return '';
    },
    request: () =>
      send('/email', 'PATCH', {
        email: $('new-email').value.trim(),
        currentPassword: $('email-password').value,
      }),
    onSuccess: (data) => {
      setProfile(data.user);
      $('current-email').textContent = data.user.email;
      $('new-email').value = '';
      $('email-password').value = '';
      setMsg(forms.email.msg, 'Email updated. Use it at your next login.', true);
    },
  });

  wire('password', {
    fallback: 'Could not change password.',
    validate: () => {
      if (!$('current-password').value) return 'Enter your current password.';
      if ($('new-password').value !== $('confirm-password').value) return 'New passwords do not match.';
      return '';
    },
    request: () =>
      send('/password', 'PATCH', {
        currentPassword: $('current-password').value,
        newPassword: $('new-password').value,
      }),
    onSuccess: () => location.replace('/login.html'),
  });

  wire('delete', {
    fallback: 'Could not delete the account.',
    confirmText: 'Delete your account and all of your bins? This cannot be undone.',
    validate: () => ($('delete-password').value ? '' : 'Enter your password to confirm.'),
    request: () => send('/account', 'DELETE', { password: $('delete-password').value }),
    onSuccess: () => location.replace('/login.html'),
  });

  profileBtn.addEventListener('click', () => {
    Object.values(forms).forEach(({ msg }) => setMsg(msg, ''));
    dialog.showModal();
  });
  closeBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  async function loadProfile() {
    try {
      const res = await fetch('/api/auth/session', { credentials: 'same-origin' });
      if (!res.ok) return;
      const { user } = await res.json();
      setProfile(user);
      $('current-username').textContent = user.username || 'not set';
      $('current-email').textContent = user.email;
    } catch {
    }
  }

  loadProfile();
})();