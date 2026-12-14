(function () {
  // 1. Configuration & Constants
  var s = document.currentScript || document.querySelector('script[data-guide-runner]');
  var apiBase = (s && s.getAttribute('data-api')) || new URL((s && s.src) || location.href).origin;
  var token = (s && s.getAttribute('data-token')) || '';
  var tourId = (s && s.getAttribute('data-tour-id')) || '';
  var userId = (s && s.getAttribute('data-user-id')) || '';
  var endpoint = (s && s.getAttribute('data-endpoint')) || '';
  var autoStart = ((s && s.getAttribute('data-auto-start')) || 'false').toLowerCase() === 'true';

  // 2. Inject CSS
  var css = `
    .pathsmart-tooltip-bubble { 
      width: 320px; 
      background: #020617; 
      color: white; 
      border-radius: 14px; 
      padding: 16px; 
      position: relative; 
      box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45); 
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      box-sizing: border-box;
      pointer-events: auto;
      z-index: 2147483647;
    }
    .pathsmart-tooltip-right::before, 
    .pathsmart-tooltip-left::before, 
    .pathsmart-tooltip-top::before, 
    .pathsmart-tooltip-bottom::before { 
      content: ""; 
      position: absolute; 
      width: 14px; 
      height: 14px; 
      background: #020617; 
      transform: rotate(45deg); 
    }
    .pathsmart-tooltip-right::before { left: -7px; top: 24px; }
    .pathsmart-tooltip-left::before { right: -7px; top: 24px; }
    .pathsmart-tooltip-top::before { bottom: -7px; left: 40px; }
    .pathsmart-tooltip-bottom::before { top: -7px; left: 40px; }
    .pathsmart-tooltip-title { color: #38bdf8; font-weight: 600; font-size: 15px; margin: 0 0 4px 0; }
    .pathsmart-tooltip-content { font-size: 13px; margin: 8px 0 12px; color: #e5e7eb; line-height: 1.4; }
    .pathsmart-tooltip-actions { display: flex; justify-content: flex-end; }
    .pathsmart-tooltip-button { background: #38bdf8; border: none; padding: 8px 14px; border-radius: 8px; cursor: pointer; font-weight: 600; color: #020617; font-size: 12px; }
  `;
  var style = document.createElement('style');
  style.type = 'text/css';
  style.appendChild(document.createTextNode(css));
  document.head.appendChild(style);

  // --- Toast Notification System ---
  var toastContainer = null;
  function showToast(message, type) {
    if (!document.body) return;
    if (!toastContainer) {
      toastContainer = document.createElement('div');
      toastContainer.id = 'ps-runner-toast-container';
      toastContainer.style.position = 'fixed';
      toastContainer.style.top = '20px';
      toastContainer.style.right = '20px';
      toastContainer.style.zIndex = '2147483649';
      toastContainer.style.display = 'flex';
      toastContainer.style.flexDirection = 'column';
      toastContainer.style.gap = '10px';
      document.body.appendChild(toastContainer);
    }
    var bgColors = {
      success: '#10b981',
      error: '#ef4444',
      warning: '#f59e0b',
      info: '#3b82f6'
    };
    var iconSvgs = {
      success: '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>',
      error: '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>',
      warning: '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>',
      info: '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>'
    };
    var color = bgColors[type] || bgColors.info;
    var icon = iconSvgs[type] || iconSvgs.info;
    var toast = document.createElement('div');
    toast.style.display = 'flex';
    toast.style.alignItems = 'center';
    toast.style.gap = '12px';
    toast.style.padding = '12px 16px';
    toast.style.borderRadius = '12px';
    toast.style.background = 'rgba(255, 255, 255, 0.95)';
    toast.style.backdropFilter = 'blur(8px)';
    toast.style.borderLeft = '4px solid ' + color;
    toast.style.boxShadow = '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)';
    toast.style.color = '#1f2937';
    toast.style.fontFamily = 'ui-sans-serif, system-ui, sans-serif';
    toast.style.fontSize = '14px';
    toast.style.fontWeight = '500';
    toast.style.minWidth = '300px';
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(50px)';
    toast.style.transition = 'all 0.4s cubic-bezier(0.16, 1, 0.3, 1)';
    toast.innerHTML = `
      <div style="color: ${color}; display: flex; align-items: center;">${icon}</div>
      <div style="flex: 1;">${message}</div>
    `;
    toastContainer.appendChild(toast);
    requestAnimationFrame(() => {
      toast.style.opacity = '1';
      toast.style.transform = 'translateX(0)';
    });
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(50px)';
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 400);
    }, 4000);
  }

  // 3. UI Elements
  var overlay = document.createElement('div');
  var tooltip = document.createElement('div');
  var backdrop = document.createElement('div');

  // Overlay styles
  overlay.style.position = 'absolute';
  overlay.style.pointerEvents = 'none';
  overlay.style.border = '3px solid #00e5ff';
  overlay.style.boxShadow = '0 0 25px rgba(0,229,255,0.9)';
  overlay.style.zIndex = '2147483646';
  overlay.style.display = 'none';
  overlay.style.transition = 'all 0.2s ease-out';

  // Backdrop styles
  backdrop.style.position = 'fixed';
  backdrop.style.inset = '0';
  backdrop.style.background = 'rgba(0,0,0,0.55)';
  backdrop.style.zIndex = '2147483645';
  backdrop.style.display = 'none';

  // Tooltip initial state
  tooltip.style.display = 'none';

  function ensureAttach() {
    if (document.body && !overlay.parentNode) document.body.appendChild(overlay);
    if (document.body && !tooltip.parentNode) document.body.appendChild(tooltip);
    if (document.body && !backdrop.parentNode) document.body.appendChild(backdrop);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    ensureAttach();
  } else {
    document.addEventListener('DOMContentLoaded', ensureAttach);
  }

  // 4. Helpers
  function normalizeUrl(u) { return (u || '').replace(/\/$/, ''); }
  
  function authHeaders() { return token ? { 'Authorization': 'Bearer ' + token } : {}; }
  
  function getJSON(u) {
    return fetch(u, { headers: authHeaders() }).then(function (r) { return r.json(); });
  }

  // Robust Element Locator (User Provided Logic)
  function findTargetElement(selectors) {
    var selectorList = Array.isArray(selectors) ? selectors : [selectors];
    
    for (var i = 0; i < selectorList.length; i++) {
      var sel = selectorList[i];
      if (!sel) continue;

      try {
        // 1. Try CSS
        try {
          var found = document.querySelector(sel);
          if (found) return found;
        } catch (e) {}

        // 2. Try XPath
        var xpathResult = document.evaluate(
          sel,
          document,
          null,
          XPathResult.FIRST_ORDERED_NODE_TYPE,
          null
        );
        if (xpathResult.singleNodeValue) {
          var node = xpathResult.singleNodeValue;
          return node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
        }

        // 3. Try Prefixed XPath (// + sel)
        if (!sel.startsWith("/") && !sel.startsWith("(") && !sel.startsWith(".")) {
          var xpathResult2 = document.evaluate(
            "//" + sel,
            document,
            null,
            XPathResult.FIRST_ORDERED_NODE_TYPE,
            null
          );
          if (xpathResult2.singleNodeValue) {
            var node2 = xpathResult2.singleNodeValue;
            return node2.nodeType === Node.TEXT_NODE ? node2.parentElement : node2;
          }
        }
      } catch (e) {
        // console.warn("Selector attempt failed:", sel, e);
      }
    }
    return null;
  }

  function renderTooltipContent(title, description, primaryLabel, primaryAction) {
    var html = '<div class="pathsmart-tooltip-title">' + (title || '') + '</div>';
    html += '<div class="pathsmart-tooltip-content">' + (description || '') + '</div>';
    html += '<div class="pathsmart-tooltip-actions">';
    html += '<button class="pathsmart-tooltip-button" data-action="' + (primaryAction || 'next') + '">' + (primaryLabel || 'Next Step →') + '</button>';
    html += '<button class="pathsmart-tooltip-button" data-action="cancel" style="margin-left:8px;background:#0B1120;color:#38bdf8;border:1px solid #38bdf8">Cancel</button>';
    html += '</div>';
    return html;
  }

  function buildSelectors(cfg) {
    var list = [];
    if (cfg && cfg.primary_selector) list.push(cfg.primary_selector);
    if (cfg && Array.isArray(cfg.fallback_selectors)) {
      for (var i = 0; i < cfg.fallback_selectors.length; i++) {
        list.push(cfg.fallback_selectors[i]);
      }
    }
    return list;
  }

  // 5. State & Core Logic
  var ACTIVE_TOUR_KEY = 'pathsmart_active_tour';
  var state = {
    steps: [],
    index: 0,
    running: false,
    storageKey: 'guide_progress_' + (tourId || 'default'),
    lastTargetEl: null,
    currentEndpoint: ''
  };
  var pendingNavUrl = null;

  function showStep(i) {
    if (i < 0 || i >= state.steps.length) return;
    
    state.index = i;
    // Legacy storage
    localStorage.setItem(state.storageKey, String(i));
    // New Robust Storage
    if (state.currentEndpoint) {
        localStorage.setItem(ACTIVE_TOUR_KEY, JSON.stringify({
            endpoint: state.currentEndpoint,
            index: i,
            tourId: tourId
        }));
    }
    
    try { 
      window.parent && window.parent.postMessage({ 
        type: 'PATHSMART_STEP_CHANGED', 
        payload: { index: i, step: state.steps[i] } 
      }, '*'); 
    } catch (e) {}
    
    var step = state.steps[i];
    var stepUrl = normalizeUrl(step.target_url);
    var currentUrl = normalizeUrl(window.location.href);

    // 🔹 URL DOES NOT MATCH TARGET
    if (stepUrl && stepUrl !== currentUrl) {
      // ✅ Case 1: First step → auto navigate to correct URL
      if (i === 0 && step.target_url) {
        window.location.href = step.target_url;
        return;
      }

      // ✅ Case 2: Later step → show center popup telling user to navigate
      var navTitle = step.title || ('Step ' + (i + 1) + ': Navigate');
      var navDesc = step.description || ('Please navigate to: ' + step.target_url + ' to continue this guide.');
      
      // Reset highlight
      overlay.style.display = 'none';
      
      // Show center popup
      backdrop.style.display = 'block';
      tooltip.className = 'pathsmart-tooltip-bubble pathsmart-tooltip-bottom'; // Defaulting to bottom arrow style if needed, or just bubble
      tooltip.style.position = 'fixed';
      tooltip.style.top = '50%';
      tooltip.style.left = '50%';
      tooltip.style.transform = 'translate(-50%, -50%)';
      tooltip.style.zIndex = '2147483647';
      pendingNavUrl = step.target_url || null;
      tooltip.innerHTML = renderTooltipContent(navTitle, navDesc, 'Go to page', 'goto');
      tooltip.style.display = 'block';
      return;
    }

    // 🔹 URL MATCHES TARGET → NORMAL ELEMENT HIGHLIGHT + TOOLTIP
    // Support new 'display_css' property from API or fallback to legacy 'cfg'
    var cfg = step.display_css || step.cfg || step.selector_cfg || {};
    if (typeof cfg === 'string') {
        try { cfg = JSON.parse(cfg); } catch(e) {}
    }
    var selectors = buildSelectors(cfg);
    var found = findTargetElement(selectors);

    if (found) {
      console.log("✅ Target found for:", step.title);
    } else {
      console.warn("Target not found for:", step.title);
      showToast('Step target not found: ' + (step.title || 'Unknown Step'), 'warning');

      overlay.style.display = 'none';
      tooltip.style.display = 'none';
      var attempts = 0;
      var maxAttempts = 7;
      var interval = setInterval(function(){
        var el = findTargetElement(selectors);
        if (el) {
          clearInterval(interval);
          state.lastTargetEl = el;
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          var r2 = el.getBoundingClientRect();
          var h2 = { top: r2.top + window.scrollY, left: r2.left + window.scrollX, width: r2.width, height: r2.height };
          overlay.style.top = h2.top + 'px';
          overlay.style.left = h2.left + 'px';
          overlay.style.width = h2.width + 'px';
          overlay.style.height = h2.height + 'px';
          overlay.style.display = 'block';
          backdrop.style.display = 'block';
          var TOOLTIP_WIDTH = 320;
          var GAP = 15;
          var spaceRight2 = window.innerWidth - (h2.left + h2.width);
          var spaceLeft2 = h2.left;
          var spaceBottom2 = window.innerHeight - (h2.top + h2.height);
          var pos2 = 'right';
          var x2 = 0;
          var y2 = 0;
          if (spaceRight2 > TOOLTIP_WIDTH + GAP) { pos2 = 'right'; x2 = h2.left + h2.width + GAP; var cy2 = h2.top + (h2.height / 2); y2 = cy2 - 30; }
          else if (spaceLeft2 > TOOLTIP_WIDTH + GAP) { pos2 = 'left'; x2 = h2.left - TOOLTIP_WIDTH - GAP; var cy3 = h2.top + (h2.height / 2); y2 = cy3 - 30; }
          else if (spaceBottom2 > 150) { pos2 = 'bottom'; x2 = h2.left + (h2.width / 2) - (TOOLTIP_WIDTH / 2); y2 = h2.top + h2.height + GAP; }
          else { pos2 = 'top'; x2 = h2.left + (h2.width / 2) - (TOOLTIP_WIDTH / 2); y2 = h2.top - 160 - GAP; }
          x2 = Math.max(10, Math.min(document.documentElement.scrollWidth - TOOLTIP_WIDTH - 10, x2));
          y2 = Math.max(10 + window.scrollY, y2);
          tooltip.className = 'pathsmart-tooltip-bubble pathsmart-tooltip-' + pos2;
          tooltip.style.position = 'absolute';
          tooltip.style.left = x2 + 'px';
          tooltip.style.top = y2 + 'px';
          tooltip.style.transform = 'translate(0, 0)';
          tooltip.style.zIndex = '2147483647';
          var btnLabel2 = (i < state.steps.length - 1) ? "Next Step →" : "Finish Guide";
          tooltip.innerHTML = renderTooltipContent(step.title, step.description, btnLabel2);
          tooltip.style.display = 'block';
          return;
        }
        attempts++;
        if (attempts >= maxAttempts) {
          clearInterval(interval);
          backdrop.style.display = 'block';
          tooltip.className = 'pathsmart-tooltip-bubble pathsmart-tooltip-bottom';
          tooltip.style.position = 'fixed';
          tooltip.style.top = '50%';
          tooltip.style.left = '50%';
          tooltip.style.transform = 'translate(-50%, -50%)';
          tooltip.style.zIndex = '2147483647';
          var notFoundTitle = "Target Not Found";
          var notFoundDesc = "We couldn't find the element for this step: <b>" + (step.title || '') + "</b>.";
          tooltip.innerHTML = renderTooltipContent(notFoundTitle, notFoundDesc, 'Skip Step', 'next');
          tooltip.style.display = 'block';
        }
      }, 200);
      return;
    }

    // ✅ Scroll into view
    found.scrollIntoView({ behavior: "smooth", block: "center" });

    // Update Highlight
    var rect = found.getBoundingClientRect();
    var highlight = {
      top: rect.top + window.scrollY,
      left: rect.left + window.scrollX,
      width: rect.width,
      height: rect.height
    };

    state.lastTargetEl = found;
    overlay.style.top = highlight.top + 'px';
    overlay.style.left = highlight.left + 'px';
    overlay.style.width = highlight.width + 'px';
    overlay.style.height = highlight.height + 'px';
    overlay.style.display = 'block';
    backdrop.style.display = 'block';

    // ✅ Tooltip anchored intelligently
    var TOOLTIP_WIDTH = 320;
    var GAP = 15;
    
    // Calculate space availability
    var spaceRight = window.innerWidth - (highlight.left + highlight.width);
    var spaceLeft = highlight.left;
    var spaceBottom = window.innerHeight - (highlight.top + highlight.height);
    
    var pos = 'right';
    var x = 0;
    var y = 0;

    // 1. Try RIGHT
    if (spaceRight > TOOLTIP_WIDTH + GAP) {
      pos = 'right';
      x = highlight.left + highlight.width + GAP;
      // Align vertically to center of element, but clamp to screen
      var elCenterY = highlight.top + (highlight.height / 2);
      y = elCenterY - 30; // 30 is approx offset to align arrow with center
    } 
    // 2. Try LEFT
    else if (spaceLeft > TOOLTIP_WIDTH + GAP) {
      pos = 'left';
      x = highlight.left - TOOLTIP_WIDTH - GAP;
      var elCenterY = highlight.top + (highlight.height / 2);
      y = elCenterY - 30;
    }
    // 3. Try BOTTOM
    else if (spaceBottom > 150) {
      pos = 'bottom';
      x = highlight.left + (highlight.width / 2) - (TOOLTIP_WIDTH / 2);
      y = highlight.top + highlight.height + GAP;
    }
    // 4. Fallback TOP
    else {
      pos = 'top';
      x = highlight.left + (highlight.width / 2) - (TOOLTIP_WIDTH / 2);
      y = highlight.top - 160 - GAP; // Approx height
    }

    x = Math.max(10, Math.min(document.documentElement.scrollWidth - TOOLTIP_WIDTH - 10, x));
    y = Math.max(10 + window.scrollY, y);

    tooltip.className = 'pathsmart-tooltip-bubble pathsmart-tooltip-' + pos;
    tooltip.style.position = 'absolute';
    tooltip.style.left = x + 'px';
    tooltip.style.top = y + 'px';
    tooltip.style.transform = 'translate(0, 0)';
    tooltip.style.zIndex = '2147483647';
    
    var btnLabel = (i < state.steps.length - 1) ? "Next Step →" : "Finish Guide";
    tooltip.innerHTML = renderTooltipContent(step.title, step.description, btnLabel);
    tooltip.style.display = 'block';
  }

  function startRun(steps, endpoint) {
    state.steps = steps || [];
    state.currentEndpoint = endpoint || '';
    
    // Check if we are resuming a saved active tour
    var resumeIndex = -1;
    try {
        var saved = JSON.parse(localStorage.getItem(ACTIVE_TOUR_KEY) || '{}');
        if (saved.endpoint === state.currentEndpoint && typeof saved.index === 'number') {
            resumeIndex = saved.index;
        }
    } catch(e) {}
    
    if (resumeIndex === -1) {
        // Fallback to legacy
        var legacySaved = parseInt(localStorage.getItem(state.storageKey) || '0', 10);
        resumeIndex = isNaN(legacySaved) ? 0 : legacySaved;
    }
    
    state.index = Math.max(0, Math.min(resumeIndex, state.steps.length - 1));
    state.running = true;
    if (state.steps.length > 0) showStep(state.index);
  }

  function stopRun() {
    state.running = false;
    overlay.style.display = 'none';
    tooltip.style.display = 'none';
    backdrop.style.display = 'none';
    try { localStorage.removeItem(state.storageKey); } catch (e) {}
    try { localStorage.removeItem(ACTIVE_TOUR_KEY); } catch (e) {}
    try { window.parent && window.parent.postMessage({ type: 'PATHSMART_GUIDE_STOPPED' }, '*'); } catch (e) {}
  }

  function next() {
    if (!state.running) return;
    var i = state.index + 1;
    if (i < state.steps.length) {
      var nextStep = state.steps[i];
      var nextUrl = normalizeUrl((nextStep && nextStep.target_url) || '');
      var currentUrl = normalizeUrl(location.href);
      
      localStorage.setItem(state.storageKey, String(i));
      if (state.currentEndpoint) {
          localStorage.setItem(ACTIVE_TOUR_KEY, JSON.stringify({
              endpoint: state.currentEndpoint,
              index: i,
              tourId: tourId
          }));
      }
      
      if (nextUrl && nextUrl !== currentUrl) {
        try { 
            window.parent && window.parent.postMessage({ 
                type: 'PATHSMART_STEP_CHANGED', 
                payload: { index: i, step: state.steps[i] } 
            }, '*'); 
        } catch (e) {}
        location.href = nextStep.target_url;
        return;
      }
      showStep(i);
    } else {
      stopRun();
    }
  }

  function prev() {
    if (!state.running) return;
    var i = state.index - 1;
    if (i >= 0) showStep(i);
  }

  function repositionActive() {
    if (!state.running) return;
    if (!state.lastTargetEl) return;
    var r = state.lastTargetEl.getBoundingClientRect();
    var h = { top: r.top + window.scrollY, left: r.left + window.scrollX, width: r.width, height: r.height };
    overlay.style.top = h.top + 'px';
    overlay.style.left = h.left + 'px';
    overlay.style.width = h.width + 'px';
    overlay.style.height = h.height + 'px';
    if (tooltip.style.display !== 'none') {
      var TOOLTIP_WIDTH = 320;
      var GAP = 15;
      var spaceRight = window.innerWidth - (h.left + h.width);
      var spaceLeft = h.left;
      var spaceBottom = window.innerHeight - (h.top + h.height);
      var pos = 'right';
      var x = 0;
      var y = 0;
      if (spaceRight > TOOLTIP_WIDTH + GAP) { pos = 'right'; x = h.left + h.width + GAP; var cy = h.top + (h.height / 2); y = cy - 30; }
      else if (spaceLeft > TOOLTIP_WIDTH + GAP) { pos = 'left'; x = h.left - TOOLTIP_WIDTH - GAP; var cy2 = h.top + (h.height / 2); y = cy2 - 30; }
      else if (spaceBottom > 150) { pos = 'bottom'; x = h.left + (h.width / 2) - (TOOLTIP_WIDTH / 2); y = h.top + h.height + GAP; }
      else { pos = 'top'; x = h.left + (h.width / 2) - (TOOLTIP_WIDTH / 2); y = h.top - 160 - GAP; }
      x = Math.max(10, Math.min(document.documentElement.scrollWidth - TOOLTIP_WIDTH - 10, x));
      y = Math.max(10 + window.scrollY, y);
      tooltip.className = 'pathsmart-tooltip-bubble pathsmart-tooltip-' + pos;
      tooltip.style.position = 'absolute';
      tooltip.style.left = x + 'px';
      tooltip.style.top = y + 'px';
    }
  }

  window.addEventListener('scroll', function(){ repositionActive(); }, { passive: true });
  window.addEventListener('resize', function(){ repositionActive(); });

  // 6. Data Fetching
  function buildUrlFromEndpoint(epOverride) {
    var ep = epOverride || endpoint;
    if (!ep) return '';
    var u = ep;
    u = u.replace('{tourId}', tourId || '');
    u = u.replace('{userId}', userId || '');
    if (u.indexOf('http') === 0) return u;
    return apiBase.replace(/\/$/, '') + '/' + u.replace(/^\//, '');
  }

  function extractSteps(data) {
    var steps = [];
    if (Array.isArray(data)) steps = data;
    else if (Array.isArray((data || {}).data)) steps = data.data;
    else if (Array.isArray((data || {}).steps)) steps = data.steps;
    else if (Array.isArray(((data || {}).data || {}).steps)) steps = data.data.steps;
    
    // Sort by step_order if available
    if (steps && steps.length > 0) {
        steps.sort(function(a, b) {
            return (a.step_order || 0) - (b.step_order || 0);
        });
    }
    
    return steps;
  }

  function fetchGuide(params) {
    var ep = '';
    if (params && params.endpoint) ep = params.endpoint;
    else ep = endpoint;
    
    var base = apiBase.replace(/\/$/, '');
    
    if (ep) {
      return getJSON(buildUrlFromEndpoint(ep)).then(function (data) {
        var list = extractSteps(data);
        startRun(list, ep);
      });
    }
    
    if (params && params.tourId) {
      return getJSON(base + '/tour-steps/' + encodeURIComponent(params.tourId)).then(function (data) {
        var list = extractSteps(data);
        startRun(list, 'tour-steps/' + params.tourId);
      });
    }
    
    if (tourId) {
      return getJSON(base + '/tour-steps/' + encodeURIComponent(tourId)).then(function (data) {
        var list = extractSteps(data);
        startRun(list, 'tour-steps/' + tourId);
      });
    }
    return Promise.resolve();
  }

  // 7. Global API & Events
  window.PathSmartGuideRunner = {
    start: function (params) {
      if (params && Array.isArray(params.steps)) {
        startRun(params.steps);
      } else {
        fetchGuide(params || {});
      }
    },
    stop: function () { stopRun(); },
    next: function () { next(); },
    prev: function () { prev(); },
    goToStep: function (i) { if (state.running) showStep(i); },
    preview: function (locator) {
      var el = findTargetElement(buildSelectors(locator || {}));
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        var r = el.getBoundingClientRect();
        overlay.style.top = (r.top + window.scrollY) + 'px';
        overlay.style.left = (r.left + window.scrollX) + 'px';
        overlay.style.width = r.width + 'px';
        overlay.style.height = r.height + 'px';
        overlay.style.display = 'block';
        backdrop.style.display = 'block';
      }
    }
  };

  tooltip.addEventListener('click', function (e) {
    var t = e.target;
    if (t && t.getAttribute) {
      var act = t.getAttribute('data-action');
      if (act === 'next') next();
      else if (act === 'goto') {
        if (pendingNavUrl) location.href = pendingNavUrl;
      }
      else if (act === 'cancel') {
        stopRun();
      }
    }
  });

  window.addEventListener('message', function (e) {
    var t = e && e.data && e.data.type;
    if (t === 'PATHSMART_RUN_GUIDE' || t === 'PS_PREVIEW_STEP') {
      var p = e.data.payload || e.data.step || {};
      
      // Normalize PS_PREVIEW_STEP format to runner format
      if (t === 'PS_PREVIEW_STEP') {
         // If it's a single step object, wrap it in array
         // Ensure cfg properties are respected
         var cfg = p.cfg || {};
         if (typeof cfg === 'string') {
             try { cfg = JSON.parse(cfg); } catch(e) {}
         }
         
         var step = {
             selector: cfg.primary_selector || p.primarySelector || p.primary_selector,
             title: p.aiTitle || p.ai_title || "Preview Step",
             content: p.aiDescription || p.ai_description || "",
             fallback_selectors: cfg.fallback_selectors || p.fallbackSelectors || p.fallback_selectors || [],
             placement: 'bottom', // Default placement
             action: 'next',
             url: p.step_url || p.url || window.location.href
         };
         
         // If URL is different, we might need to navigate?
         // For now, assume iframe is on correct page or user handles it.
         startRun([step]);
         return;
      }

      if (p && Array.isArray(p.steps)) {
        startRun(p.steps);
      } else {
        fetchGuide(p);
      }
    }
    if (t === 'PATHSMART_STOP_GUIDE') { stopRun(); }
    if (t === 'PATHSMART_NEXT_STEP') { next(); }
    if (t === 'PATHSMART_PREV_STEP') { prev(); }
    if (t === 'PATHSMART_GOTO_STEP') { 
      var idx = e.data.payload;
      if (typeof idx === 'number' && state.running) showStep(idx);
    }
    if (t === 'PATHSMART_PREVIEW_SELECTOR') {
      var loc = e.data.payload;
      var el = findTargetElement(buildSelectors(loc || {}));
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        var r = el.getBoundingClientRect();
        overlay.style.top = (r.top + window.scrollY) + 'px';
        overlay.style.left = (r.left + window.scrollX) + 'px';
        overlay.style.width = r.width + 'px';
        overlay.style.height = r.height + 'px';
        overlay.style.display = 'block';
        backdrop.style.display = 'block';
      }
    }
  });

  try {
    window.parent && window.parent.postMessage({ type: 'PATHSMART_RUNNER_READY' }, '*');
  } catch (e) { }

  window.addEventListener('popstate', function(){ if (state.running) showStep(state.index); });
  window.addEventListener('hashchange', function(){ if (state.running) showStep(state.index); });
  document.addEventListener('keydown', function(e){ 
    if (!state.running) return;
    if (e.key === 'Escape') { stopRun(); }
    if (e.key === 'ArrowRight') { next(); }
    if (e.key === 'ArrowLeft') { prev(); }
  });

  function initRunner() {
      // 1. Try to resume an active tour from storage (Priority #1)
      try {
          var savedActive = JSON.parse(localStorage.getItem(ACTIVE_TOUR_KEY) || '{}');
          if (savedActive.endpoint) {
              console.log("PathSmart: Resuming active tour from", savedActive.endpoint);
              fetchGuide({ endpoint: savedActive.endpoint });
              return; // Do not auto-start default if we are resuming
          }
      } catch(e) {
          console.error("PathSmart: Error resuming active tour", e);
      }

      // 2. Fallback to configured auto-start (Priority #2)
      if (autoStart) {
          console.log("PathSmart: Auto-starting default tour configuration");
          fetchGuide({});
      }
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
      initRunner();
  } else {
      document.addEventListener('DOMContentLoaded', initRunner);
  }

})();
