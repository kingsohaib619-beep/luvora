/* Luvora login bootstrap — external file so the site's CSP can execute it safely. */
(function () {
  'use strict';
  const status = document.getElementById('loginMessage');

  function showLoadError() {
    if (!status) return;
    status.textContent = document.documentElement.lang === 'en'
      ? 'The sign-in service could not load. Check your connection and refresh the page.'
      : 'تعذر تحميل خدمة تسجيل الدخول. تحقق من الإنترنت ثم أعد تحديث الصفحة.';
    status.className = 'login-message is-error';
  }

  function load(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Failed to load ' + src));
      document.head.appendChild(script);
    });
  }

  async function loadSupabaseSdk() {
    const sources = [
      'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js',
      'https://unpkg.com/@supabase/supabase-js@2/dist/umd/supabase.js'
    ];
    let lastError;
    for (const src of sources) {
      try {
        await load(src);
        if (window.supabase && typeof window.supabase.createClient === 'function') return;
        lastError = new Error('Supabase browser SDK did not expose createClient: ' + src);
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError || new Error('Supabase SDK unavailable');
  }

  async function boot() {
    try {
      await loadSupabaseSdk();
      await load('/assets/js/config.js?v=20261220-login4');
      const config = window.LUVORA_CONFIG;
      if (!config || !config.SUPABASE_URL || !config.SUPABASE_ANON_KEY) {
        throw new Error('Supabase project configuration is missing');
      }
      await load('/assets/js/login.js?v=20261220-login4');
    } catch (error) {
      console.error('[Luvora login bootstrap]', error);
      showLoadError();
    }
  }

  boot();
})();
