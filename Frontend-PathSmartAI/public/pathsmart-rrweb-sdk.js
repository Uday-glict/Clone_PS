;(function () {
  function ensureMatchesPolyfill() {
    try {
      var p = Element && Element.prototype
      if (!p) return
      var native =
        p.matches ||
        p.msMatchesSelector ||
        p.webkitMatchesSelector
      if (!p.matches) {
        if (native) {
          p.matches = native
        } else {
          p.matches = function (selector) {
            var node = this
            if (!node || node.nodeType !== 1) return false
            var list = (node.document || node.ownerDocument).querySelectorAll(selector)
            var i = 0
            while (list[i] && list[i] !== node) i++
            return !!list[i]
          }
        }
      }
    } catch (e) {}
  }
  function ensureNodeMatchesPolyfill() {
    try {
      var NP = Node && Node.prototype
      var EP = Element && Element.prototype
      if (!NP) return
      if (typeof NP.matches !== 'function') {
        NP.matches = function (selector) {
          var node = this
          if (node && node.nodeType === 1 && EP && typeof EP.matches === 'function') {
            return EP.matches.call(node, selector)
          }
          return false
        }
      }
    } catch (e) {}
  }
  function buildPrivacyConfig() {
    var cfg = state.config || {}
    var enableMasking = cfg.enableMasking !== false
    var sensitiveKeys = cfg.sensitiveKeys && Array.isArray(cfg.sensitiveKeys) ? cfg.sensitiveKeys : ['password', 'token', 'authorization', 'email', 'phone']
    var keys = {}
    for (var i = 0; i < sensitiveKeys.length; i++) {
      try {
        var k = String(sensitiveKeys[i]).toLowerCase()
        if (k) keys[k] = true
      } catch (e) {}
    }
    var maskAllInputs = cfg.maskAllInputs !== false
    var maskInputOptions =
      cfg.maskInputOptions && typeof cfg.maskInputOptions === 'object'
        ? cfg.maskInputOptions
        : { password: true, email: true, text: true, textarea: true, tel: true }
    return { enableMasking: enableMasking, sensitiveKeys: keys, maskAllInputs: maskAllInputs, maskInputOptions: maskInputOptions }
  }
  function isLikelyEmail(s) {
    return typeof s === 'string' && /[^\s@]+@[^\s@]+\.[^\s@]+/.test(s)
  }
  function maskEmail(s) {
    try {
      var m = String(s).match(/^\s*([^@]+)@([^@]+)\s*$/)
      if (!m) return '***@***'
      var domain = m[2] || ''
      var parts = domain.split('.')
      var tld = parts.length > 1 ? parts[parts.length - 1] : ''
      return '***@***' + (tld ? '.' + tld : '')
    } catch (e) {
      return '***@***'
    }
  }
  function maskPhone(s) {
    var str = String(s)
    var digits = str.replace(/\D/g, '')
    if (digits.length < 8) return '******'
    var last4 = digits.slice(-4)
    return '******' + last4
  }
  function maskToken(s) {
    var str = String(s)
    var bearer = str.match(/^\s*Bearer\s+(.+)\s*$/i)
    if (bearer) return 'Bearer ******'
    return '******'
  }
  function maskSensitiveData(value, privacy) {
    if (!privacy || !privacy.enableMasking) return value
    if (value == null) return value
    if (typeof value !== 'string') return value
    var s = value
    if (!s) return s
    if (isLikelyEmail(s)) return maskEmail(s)
    if (/authorization\s*:|bearer\s+/i.test(s)) return maskToken(s)
    var digits = s.replace(/\D/g, '')
    if (digits.length >= 10) return maskPhone(s)
    if (s.length > 20) return '******'
    return s
  }
  function safeStringify(v) {
    try {
      var seen = typeof WeakSet !== 'undefined' ? new WeakSet() : null
      return JSON.stringify(v, function (k, val) {
        if (!val || typeof val !== 'object') return val
        if (!seen) return val
        if (seen.has(val)) return '[Circular]'
        seen.add(val)
        return val
      })
    } catch (e) {
      try {
        return String(v)
      } catch (e2) {
        return '[Unserializable]'
      }
    }
  }
  function isSensitiveKey(key, privacy) {
    if (!privacy || !privacy.enableMasking) return false
    try {
      var k = String(key).toLowerCase()
      if (privacy.sensitiveKeys && privacy.sensitiveKeys[k]) return true
      if (k.indexOf('password') >= 0) return true
      if (k.indexOf('token') >= 0) return true
      if (k.indexOf('authorization') >= 0) return true
      if (k.indexOf('email') >= 0) return true
      if (k.indexOf('phone') >= 0 || k.indexOf('tel') >= 0) return true
      return false
    } catch (e) {
      return false
    }
  }
  function sanitizeObject(obj, privacy, depth, seen) {
    if (!privacy || !privacy.enableMasking) return obj
    if (obj == null) return obj
    var t = typeof obj
    if (t === 'string') return maskSensitiveData(obj, privacy)
    if (t === 'number' || t === 'boolean') return obj
    if (t === 'function') return undefined
    if (obj instanceof Date) return obj.toISOString()
    if (obj instanceof Error) {
      return {
        name: obj.name,
        message: maskSensitiveData(obj.message, privacy),
        stack: obj.stack ? maskSensitiveData(obj.stack, privacy) : undefined
      }
    }
    if (!depth) depth = 0
    if (depth > 4) return '[Object]'
    if (!seen) {
      seen = typeof WeakSet !== 'undefined' ? new WeakSet() : null
    }
    if (seen && t === 'object') {
      if (seen.has(obj)) return '[Circular]'
      seen.add(obj)
    }
    if (Array.isArray(obj)) {
      var outA = []
      var max = obj.length > 50 ? 50 : obj.length
      for (var i = 0; i < max; i++) outA.push(sanitizeObject(obj[i], privacy, depth + 1, seen))
      return outA
    }
    var out = {}
    try {
      for (var k in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, k)) continue
        var v = obj[k]
        if (isSensitiveKey(k, privacy)) {
          if (typeof v === 'string' && isLikelyEmail(v)) out[k] = maskEmail(v)
          else if (typeof v === 'string' && /authorization\s*:|bearer\s+/i.test(v)) out[k] = maskToken(v)
          else if (typeof v === 'string' && v.replace(/\D/g, '').length >= 8) out[k] = maskPhone(v)
          else out[k] = '******'
        } else {
          out[k] = sanitizeObject(v, privacy, depth + 1, seen)
        }
      }
    } catch (e) {}
    return out
  }
  function sanitizeUrl(url, privacy) {
    if (!privacy || !privacy.enableMasking) return url
    if (typeof url !== 'string') return url
    var u = url
    try {
      var parsed = new URL(u, (typeof window !== 'undefined' && window.location && window.location.href) ? window.location.href : undefined)
      var sp = parsed.searchParams
      var changed = false
      sp.forEach(function (v, k) {
        if (isSensitiveKey(k, privacy)) {
          sp.set(k, maskSensitiveData(v, privacy))
          changed = true
        }
      })
      if (changed) parsed.search = sp.toString()
      return parsed.toString()
    } catch (e) {
      try {
        var qIndex = u.indexOf('?')
        if (qIndex === -1) return u
        var base = u.slice(0, qIndex)
        var qs = u.slice(qIndex + 1)
        var parts = qs.split('&')
        for (var i = 0; i < parts.length; i++) {
          var p = parts[i]
          var eq = p.indexOf('=')
          if (eq === -1) continue
          var key = decodeURIComponent(p.slice(0, eq))
          var val = decodeURIComponent(p.slice(eq + 1))
          if (isSensitiveKey(key, privacy)) {
            parts[i] = encodeURIComponent(key) + '=' + encodeURIComponent(maskSensitiveData(val, privacy))
          }
        }
        return base + '?' + parts.join('&')
      } catch (e2) {
        return u
      }
    }
  }

  var state = {
    config: null,
    sessionId: null,
    visitorId: null,
    events: [],
    consoleLogs: [],
    networkCalls: [],
    jsErrors: [],
    timer: null,
    startedAtMs: Date.now(),
    lastEventAtMs: Date.now(),
    errorPopupShown: false,
    savedPopupShown: false,
    saveFailedPopupShown: false
  }
  function uid() {
    return Math.random().toString(36).slice(2) + Date.now().toString(36)
  }
  function getOrCreateStoredId(key) {
    try {
      if (!window.localStorage) return uid()
      var existing = window.localStorage.getItem(key)
      if (existing) return existing
      var created = uid()
      window.localStorage.setItem(key, created)
      return created
    } catch (e) {
      return uid()
    }
  }
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script')
      s.src = src
      s.async = true
      s.onload = resolve
      s.onerror = reject
      document.head.appendChild(s)
    })
  }
  function startBatching() {
    if (state.timer) return
    state.timer = setInterval(flush, 5000)
  }
  function stopBatching() {
    if (!state.timer) return
    clearInterval(state.timer)
    state.timer = null
  }
  function safeAlert(msg) {
    try {
      if (typeof window !== 'undefined' && typeof window.alert === 'function') window.alert(msg)
    } catch (e) {}
  }
  function touch() {
    state.lastEventAtMs = Date.now()
  }
  function buildMetadata() {
    var base = {
      url: (typeof window !== 'undefined' && window.location ? window.location.href : undefined) || undefined,
      referrer: (typeof document !== 'undefined' && document.referrer ? document.referrer : undefined) || undefined,
      userAgent: (typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : undefined) || undefined,
      viewport: (typeof window !== 'undefined' && window.innerWidth ? { w: window.innerWidth, h: window.innerHeight } : undefined) || undefined
    }
    try {
      if (state.config && state.config.metadata && typeof state.config.metadata === 'object') {
        for (var k in state.config.metadata) base[k] = state.config.metadata[k]
      }
    } catch (e) {}
    return base
  }
  function flush() {
    if (!state.config) return
    if (!state.sessionId) return
    if (
      state.events.length === 0 &&
      state.consoleLogs.length === 0 &&
      state.networkCalls.length === 0 &&
      state.jsErrors.length === 0
    ) {
      return
    }
    touch()
    var privacy = buildPrivacyConfig()
    var payload = {
      projectId: (state.config && (state.config.projectId || state.config.productKey)) ? (state.config.projectId || state.config.productKey) : 'demo-project',
      tenantId: (state.config && (state.config.tenantId || state.config.tenant_id)) ? (state.config.tenantId || state.config.tenant_id) : null,
      sessionId: state.sessionId,
      visitorId: (state.config && (state.config.visitorId || state.config.visitor_id)) ? (state.config.visitorId || state.config.visitor_id) : (state.visitorId || null),
      userId: (state.config && (state.config.userId || state.config.user_id)) ? (state.config.userId || state.config.user_id) : null,
      startedAt: (state.config && (state.config.startedAt || state.config.started_at)) ? (state.config.startedAt || state.config.started_at) : new Date(state.startedAtMs).toISOString(),
      lastEventAt: (state.config && (state.config.lastEventAt || state.config.last_event_at)) ? (state.config.lastEventAt || state.config.last_event_at) : new Date(state.lastEventAtMs).toISOString(),
      metadata: sanitizeObject(buildMetadata(), privacy),
      events: state.events.splice(0),
      consoleLogs: state.consoleLogs.splice(0).map(function (l) { return sanitizeObject(l, privacy) }),
      networkCalls: state.networkCalls.splice(0).map(function (n) { return sanitizeObject(n, privacy) }),
      jsErrors: state.jsErrors.splice(0).map(function (e) { return sanitizeObject(e, privacy) })
    }
    try {
      var endpoint =
        state.config.ingestEndpoint ||
        state.config.apiEndpoint ||
        'http://localhost:3000/session-replay/ingest'
      if (!endpoint) return
      var hadError = payload.jsErrors && payload.jsErrors.length > 0
      if (state.config && state.config.uploadOnErrorOnly !== false && !hadError) return
      fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(function (res) {
        if (!res || !res.ok) return
        if (hadError && !state.savedPopupShown) {
          state.savedPopupShown = true
          safeAlert('Session replay details saved successfully.')
        }
      }).catch(function () {
        if (hadError && !state.saveFailedPopupShown) {
          state.saveFailedPopupShown = true
          safeAlert('Failed to save session replay details.')
        }
      })
    } catch (e) {}
  }
  function captureConsole() {
    var levels = ['log', 'info', 'warn', 'error']
    levels.forEach(function (lv) {
      var orig = console[lv]
      console[lv] = function () {
        try {
          var args = Array.prototype.slice.call(arguments)
          var privacy = buildPrivacyConfig()
          touch()
          state.consoleLogs.push({
            level: lv,
            message: args.map(function (a) {
              try {
                var v = sanitizeObject(a, privacy)
                if (typeof v === 'string') return v
                return safeStringify(v)
              } catch (e) {
                return String(a)
              }
            }).join(' '),
            timestamp_ms: Date.now(),
            time_offset_ms: Date.now() - state.startedAtMs
          })
        } catch (e) {}
        return orig.apply(console, arguments)
      }
    })
  }
  function captureErrors() {
    window.addEventListener('error', function (e) {
      try {
        var privacy = buildPrivacyConfig()
        touch()
        state.jsErrors.push({
          message: maskSensitiveData(e.message, privacy),
          stack: e.error && e.error.stack ? maskSensitiveData(e.error.stack, privacy) : undefined,
          level: 'error',
          timestamp_ms: Date.now(),
          time_offset_ms: Date.now() - state.startedAtMs
        })
        if (!state.errorPopupShown) {
          state.errorPopupShown = true
          safeAlert('Error detected. Capturing session replay now.')
        }
        flush()
      } catch (err) {}
    })
    window.addEventListener('unhandledrejection', function (e) {
      try {
        var msg = e.reason && e.reason.message ? e.reason.message : String(e.reason)
        var privacy = buildPrivacyConfig()
        touch()
        state.jsErrors.push({
          message: maskSensitiveData(msg, privacy),
          level: 'error',
          timestamp_ms: Date.now(),
          time_offset_ms: Date.now() - state.startedAtMs
        })
        if (!state.errorPopupShown) {
          state.errorPopupShown = true
          safeAlert('Error detected. Capturing session replay now.')
        }
        flush()
      } catch (err) {}
    })
  }
  function captureFetch() {
    var orig = window.fetch
    window.fetch = function (input, init) {
      var method = (init && init.method) || 'GET'
      var url = typeof input === 'string' ? input : input.url
      var privacy = buildPrivacyConfig()
      var start = performance.now()
      return orig(input, init).then(function (res) {
        try {
          touch()
          var duration = performance.now() - start
          state.networkCalls.push({
            method: method,
            url: sanitizeUrl(url, privacy),
            status: res.status,
            duration_ms: duration,
            timestamp_ms: Date.now(),
            time_offset_ms: Date.now() - state.startedAtMs
          })
        } catch (e) {}
        return res
      }).catch(function (err) {
        try {
          touch()
          var durationE = performance.now() - start
          state.networkCalls.push({
            method: method,
            url: sanitizeUrl(url, privacy),
            status: 0,
            duration_ms: durationE,
            timestamp_ms: Date.now(),
            time_offset_ms: Date.now() - state.startedAtMs
          })
        } catch (e2) {}
        throw err
      })
    }
  }
  function captureXHR() {
    var Orig = window.XMLHttpRequest
    function X() {
      var xhr = new Orig()
      var url = ''
      var method = 'GET'
      var start = 0
      var open = xhr.open
      xhr.open = function (m, u) {
        method = m
        url = u
        return open.apply(xhr, arguments)
      }
      var send = xhr.send
      xhr.send = function () {
        var privacy = buildPrivacyConfig()
        start = performance.now()
        xhr.addEventListener('loadend', function () {
          try {
            touch()
            var duration = performance.now() - start
            state.networkCalls.push({
              method: method,
              url: sanitizeUrl(url, privacy),
              status: xhr.status,
              duration_ms: duration,
              timestamp_ms: Date.now(),
              time_offset_ms: Date.now() - state.startedAtMs
            })
          } catch (e) {}
        })
        return send.apply(xhr, arguments)
      }
      return xhr
    }
    window.XMLHttpRequest = X
  }
  function ensureRrweb() {
    var has = !!window.rrweb && !!window.rrweb.record
    if (has) return Promise.resolve()
    return loadScript('https://cdn.jsdelivr.net/npm/rrweb@latest/dist/rrweb.min.js')
  }
  function startRecording() {
    try {
      var privacy = buildPrivacyConfig()
      var opts = {
        emit: function (e) {
          touch()
          state.events.push(e)
        }
      }
      if (privacy && privacy.enableMasking) {
        ensureMatchesPolyfill()
        ensureNodeMatchesPolyfill()
        opts.maskAllInputs = privacy.maskAllInputs
        opts.maskInputOptions = privacy.maskInputOptions
        opts.maskTextSelector = '[data-rrweb-mask]'
        opts.blockSelector = '[data-rrweb-block]'
      }
      window.rrweb.record(opts)
    } catch (e) {}
  }
  function init(cfg) {
    state.config = cfg || {}
    state.sessionId = (cfg && (cfg.sessionId || cfg.session_id)) ? (cfg.sessionId || cfg.session_id) : uid()
    state.visitorId = (cfg && (cfg.visitorId || cfg.visitor_id)) ? (cfg.visitorId || cfg.visitor_id) : getOrCreateStoredId('ps_vid')
    state.startedAtMs = Date.now()
    state.lastEventAtMs = state.startedAtMs
    ensureMatchesPolyfill()
    ensureNodeMatchesPolyfill()
    captureConsole()
    captureErrors()
    captureFetch()
    captureXHR()
    ensureRrweb().then(startRecording)
  }
  window.PathSmart = { init: init }
})()
