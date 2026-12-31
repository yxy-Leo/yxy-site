(function () {
  'use strict';

  var config = window.PHOTO_CONFIG;
  var byId = function (id) { return document.getElementById(id); };
  var client = null;
  var currentSession = null;
  var ownerEmail = '';
  var authFlowType = '';
  var invitePromptShown = false;

  function setMessage(element, text, kind) {
    if (!element) return;
    element.textContent = text || '';
    element.classList.remove('is-error', 'is-success');
    if (kind === 'error') element.classList.add('is-error');
    if (kind === 'success') element.classList.add('is-success');
  }

  function setBusy(button, busy, busyText) {
    if (!button) return;
    if (!button.dataset.idleText) button.dataset.idleText = button.textContent;
    button.disabled = !!busy;
    button.textContent = busy ? busyText : button.dataset.idleText;
  }

  function errorText(error) {
    var message = String((error && (error.message || error.error_description)) || error || '');
    if (/invalid login|invalid credentials/i.test(message)) {
      return '邮箱或密码不正确。';
    }
    if (/email not confirmed/i.test(message)) {
      return '这个站长账号的邮箱还没有确认。';
    }
    if (/rate limit|too many/i.test(message)) {
      return '尝试次数太多，请稍后再试。';
    }
    if (/session|jwt|not authenticated|expired/i.test(message)) {
      return '登录状态已过期，请重新登录站长账号。';
    }
    if (/password/i.test(message)) {
      return '密码不符合要求，请换一个至少 8 位、未在其他网站用过的密码。';
    }
    return '操作没有完成，请稍后再试。';
  }

  function isOwner(session) {
    return !!(
      session &&
      session.user &&
      ownerEmail &&
      String(session.user.email || '').toLowerCase() === ownerEmail
    );
  }

  function detectAuthFlow() {
    try {
      var hashParams = new URLSearchParams(String(window.location.hash || '').replace(/^#/, ''));
      var queryParams = new URLSearchParams(String(window.location.search || ''));
      authFlowType = hashParams.get('type') || queryParams.get('type') || '';
    } catch (error) {
      authFlowType = '';
    }
  }

  function renderAuth(session) {
    currentSession = session || null;
    var signedOut = byId('ownerAccountSignedOut');
    var signedIn = byId('ownerAccountSignedIn');
    var state = byId('ownerAccountState');
    if (!signedOut || !signedIn) return;

    if (isOwner(currentSession)) {
      signedOut.hidden = true;
      signedIn.hidden = false;
      if (state) {
        state.textContent = '已登录';
        state.classList.add('is-signed-in');
      }
      var email = byId('ownerCurrentEmail');
      if (email) email.textContent = currentSession.user.email;
      if ((authFlowType === 'invite' || authFlowType === 'recovery') && !invitePromptShown) {
        invitePromptShown = true;
        setMessage(
          byId('ownerPasswordMessage'),
          '你已通过邮件链接登录。请设置一个登录密码，以后就可以用邮箱和密码登录。',
          'success'
        );
      }
      return;
    }

    signedIn.hidden = true;
    signedOut.hidden = false;
    if (state) {
      state.textContent = '未登录';
      state.classList.remove('is-signed-in');
    }
    var passwordForm = byId('ownerPasswordForm');
    if (passwordForm) passwordForm.reset();
    setMessage(byId('ownerPasswordMessage'), '', '');

    if (session) {
      setMessage(byId('ownerLoginMessage'), '当前登录账号不是站长邮箱，已退出。', 'error');
      if (client && client.auth && typeof client.auth.signOut === 'function') {
        client.auth.signOut();
      }
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    var submit = byId('ownerLoginSubmit');
    var message = byId('ownerLoginMessage');
    var emailInput = byId('ownerLoginEmail');
    var passwordInput = byId('ownerLoginPassword');

    if (!client) {
      setMessage(message, '登录服务还没有准备好，请稍后再试。', 'error');
      return;
    }
    if (submit && submit.disabled) return;

    var email = String((emailInput && emailInput.value) || '').trim().toLowerCase();
    var password = String((passwordInput && passwordInput.value) || '');
    if (!email || !password) {
      setMessage(message, '请输入站长邮箱和密码。', 'error');
      return;
    }
    if (email !== ownerEmail) {
      setMessage(message, '请使用站长邮箱登录。', 'error');
      return;
    }

    setBusy(submit, true, '登录中…');
    setMessage(message, '', '');
    try {
      var result = await client.auth.signInWithPassword({ email: email, password: password });
      if (result.error) throw result.error;
      var session = result.data && result.data.session;
      if (!isOwner(session)) {
        await client.auth.signOut();
        setMessage(message, '这个账号不是站长邮箱，已退出。', 'error');
      } else {
        if (passwordInput) passwordInput.value = '';
        renderAuth(session);
      }
    } catch (error) {
      setMessage(message, errorText(error), 'error');
    } finally {
      setBusy(submit, false);
    }
  }

  async function handleLogout() {
    if (!client) return;
    var button = byId('ownerLogout');
    if (button && button.disabled) return;
    setBusy(button, true, '退出中…');
    try {
      var result = await client.auth.signOut();
      if (result && result.error) throw result.error;
      renderAuth(null);
      setMessage(byId('ownerLoginMessage'), '已退出登录。', 'success');
    } catch (error) {
      setMessage(byId('ownerLoginMessage'), '退出登录没有完成，请稍后再试。', 'error');
    } finally {
      setBusy(button, false);
    }
  }

  async function handleSetPassword(event) {
    event.preventDefault();
    var submit = byId('ownerSetPassword');
    var message = byId('ownerPasswordMessage');
    var passwordInput = byId('ownerNewPassword');
    var confirmInput = byId('ownerNewPasswordConfirm');

    if (!isOwner(currentSession) || !client) {
      setMessage(message, '请先用站长账号登录。', 'error');
      return;
    }
    if (submit && submit.disabled) return;

    var password = String((passwordInput && passwordInput.value) || '');
    var confirmation = String((confirmInput && confirmInput.value) || '');
    if (password.length < 8) {
      setMessage(message, '密码至少需要 8 位。', 'error');
      return;
    }
    if (password.length > 72) {
      setMessage(message, '密码最多 72 位。', 'error');
      return;
    }
    if (password !== confirmation) {
      setMessage(message, '两次输入的密码不一致。', 'error');
      return;
    }

    setBusy(submit, true, '保存中…');
    setMessage(message, '', '');
    try {
      var result = await client.auth.updateUser({ password: password });
      if (result.error) throw result.error;
      if (passwordInput) passwordInput.value = '';
      if (confirmInput) confirmInput.value = '';
      setMessage(message, '密码已保存。下次可以直接用邮箱和密码登录。', 'success');
    } catch (error) {
      setMessage(message, errorText(error), 'error');
    } finally {
      setBusy(submit, false);
    }
  }

  function showUnavailable() {
    var signedOut = byId('ownerAccountSignedOut');
    if (signedOut) signedOut.hidden = false;
    var state = byId('ownerAccountState');
    if (state) state.textContent = '登录服务暂时没有准备好';
    var submit = byId('ownerLoginSubmit');
    if (submit) submit.disabled = true;
    setMessage(byId('ownerLoginMessage'), '登录服务暂时没有准备好，请稍后再试。', 'error');
  }

  function initialize() {
    detectAuthFlow();

    var loginForm = byId('ownerLoginForm');
    if (loginForm) loginForm.addEventListener('submit', handleLogin);
    var passwordForm = byId('ownerPasswordForm');
    if (passwordForm) passwordForm.addEventListener('submit', handleSetPassword);
    var logout = byId('ownerLogout');
    if (logout) logout.addEventListener('click', handleLogout);

    var loginEmail = byId('ownerLoginEmail');
    if (loginEmail && config && config.ownerEmail) loginEmail.value = config.ownerEmail;

    if (!config || !window.supabase || typeof window.supabase.createClient !== 'function') {
      showUnavailable();
      return;
    }

    ownerEmail = String(config.ownerEmail || '').trim().toLowerCase();

    try {
      client = window.supabase.createClient(config.supabaseUrl, config.supabaseKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });
    } catch (error) {
      showUnavailable();
      return;
    }

    client.auth.onAuthStateChange(function (_event, session) {
      window.setTimeout(function () {
        renderAuth(session);
      }, 0);
    });

    client.auth.getSession().then(function (result) {
      renderAuth(result && result.data ? result.data.session : null);
    });
  }

  initialize();
})();
