(function () {
  // --- 1. Configuration & Constants ---
  var script = document.currentScript || document.querySelector('script[data-pathsmart-builder]');
  var apiBase = (script && script.getAttribute('data-api-url')) || 'http://122.169.107.32:4501';
  var token = (script && script.getAttribute('data-token')) || '';
  var productId = (script && script.getAttribute('data-product-id')) || '';
  var userId = (script && script.getAttribute('data-user-id')) || 'anonymous';

  // Key combination: Ctrl + Alt + G
  var ACTIVATION_KEYS = {
    ctrl: true,
    alt: true,
    code: 'KeyG'
  };

  // Helper: UUID v4 Generator (Polyfill)
  // Replaces dependency on crypto.randomUUID() which may not be available in all contexts
  function uuidv4() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  // State
  var state = {
    isRecording: false,
    mediaStream: null,
    videoElement: null,
    canvasElement: null,
    events: [],
    sessionId: null,
    ui: null,
    permissionOverlayShown: false,
    permissionOverlayEl: null,
    captureRequestPending: false,
    lastResumeAttempt: 0,
    editor: {
      active: false,
      mode: null,
      step: null
    }
  };

  var statusEl = null;
  var statusTimeoutId = null;

  function showStatus(message, bgColor) {
    if (!document.body) return;
    if (!statusEl) {
      statusEl = document.createElement('div');
      statusEl.id = 'ps-builder-status';
      statusEl.style.position = 'fixed';
      statusEl.style.bottom = '20px';
      statusEl.style.right = '20px';
      statusEl.style.padding = '8px 14px';
      statusEl.style.borderRadius = '999px';
      statusEl.style.fontFamily = 'system-ui, sans-serif';
      statusEl.style.fontSize = '12px';
      statusEl.style.fontWeight = '500';
      statusEl.style.color = '#f9fafb';
      statusEl.style.backgroundColor = '#111827';
      statusEl.style.boxShadow = '0 4px 12px rgba(0,0,0,0.25)';
      statusEl.style.zIndex = '2147483647';
      statusEl.style.opacity = '0';
      statusEl.style.transition = 'opacity 0.25s ease';
      document.body.appendChild(statusEl);
    }
    statusEl.textContent = message;
    statusEl.style.backgroundColor = bgColor || '#111827';
    statusEl.style.opacity = '1';
    if (statusTimeoutId) clearTimeout(statusTimeoutId);
    statusTimeoutId = setTimeout(function () {
      if (statusEl) statusEl.style.opacity = '0';
    }, 3000);
  }

  // --- 1.5 Persistence Helpers ---
  var STORAGE_KEY = 'PS_BUILDER_STATE';

  function saveState() {
    try {
      var data = {
        isRecording: state.isRecording,
        sessionId: state.sessionId,
        stepCounter: state.stepCounter,
        main_title: state.main_title,
        main_description: state.main_description
      };
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.error('Failed to save state', e);
    }
  }

  function loadState() {
    try {
      var raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch (e) {
      console.error('Failed to load state', e);
    }
    return null;
  }

  function clearState() {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch (e) { }
  }

  // --- 2. UI Elements (Recording Indicator) ---
  function createUI() {
    if (state.ui) return state.ui;

    var container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.bottom = '20px';
    container.style.left = '50%';
    container.style.transform = 'translateX(-50%)';
    container.style.backgroundColor = '#ef4444'; // Red for recording
    container.style.color = 'white';
    container.style.padding = '10px 20px';
    container.style.borderRadius = '30px';
    container.style.fontFamily = 'system-ui, sans-serif';
    container.style.fontSize = '14px';
    container.style.fontWeight = '600';
    container.style.boxShadow = '0 4px 12px rgba(0,0,0,0.3)';
    container.style.zIndex = '2147483647';
    container.style.display = 'flex';
    container.style.alignItems = 'center';
    container.style.gap = '10px';
    container.style.cursor = 'default';
    container.style.transition = 'all 0.3s ease';

    var dot = document.createElement('div');
    dot.style.width = '10px';
    dot.style.height = '10px';
    dot.style.backgroundColor = 'white';
    dot.style.borderRadius = '50%';
    dot.style.animation = 'ps-pulse 1.5s infinite';

    var text = document.createElement('span');
    text.innerText = 'Recording Guide... (Ctrl+Alt+G to Stop)';

    var stopBtn = document.createElement('button');
    stopBtn.innerText = 'Stop';
    stopBtn.style.background = 'white';
    stopBtn.style.color = '#ef4444';
    stopBtn.style.border = 'none';
    stopBtn.style.borderRadius = '4px';
    stopBtn.style.padding = '4px 8px';
    stopBtn.style.fontSize = '12px';
    stopBtn.style.fontWeight = 'bold';
    stopBtn.style.cursor = 'pointer';
    stopBtn.onclick = function (e) {
      e.stopPropagation();
      stopRecording();
    };

    container.appendChild(dot);
    container.appendChild(text);
    container.appendChild(stopBtn);

    // Inject styles for animation
    var style = document.createElement('style');
    style.innerHTML = `
      @keyframes ps-pulse {
        0% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.5; transform: scale(0.8); }
        100% { opacity: 1; transform: scale(1); }
      }
    `;
    document.head.appendChild(style);

    return container;
  }

  // --- 3. Screen Capture Logic (Restored getDisplayMedia) ---
  async function startScreenCapture() {
    if (state.captureRequestPending) return false;
    if (state.mediaStream) return true;
    state.captureRequestPending = true;
    try {
      // Prompt user to select "This Tab" or entire screen
      // preferCurrentTab is a hint (Chrome/Edge)
      var stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          cursor: "always",
          displaySurface: "browser" // Hint to prefer browser tab
        },
        audio: false,
        preferCurrentTab: true // Experimental hint
      });

      state.mediaStream = stream;

      // Create hidden video element to play the stream
      state.videoElement = document.createElement('video');
      state.videoElement.srcObject = stream;
      state.videoElement.muted = true;
      state.videoElement.play();

      // Wait for video to be ready
      await new Promise((resolve) => {
        state.videoElement.onloadedmetadata = () => {
          resolve();
        };
      });

      // Handle stream stop (user clicks "Stop sharing" in browser UI)
      stream.getVideoTracks()[0].onended = function () {
        // Only stop if we are still on the same page and recording
        // If we navigated, this stream is dead anyway
        if (state.isRecording) {
          // Optional: warn user or pause?
          // For now, let's treat it as stop
          // But if we want to allow re-capture, maybe we shouldn't stop?
          // However, "Stop sharing" usually means "I'm done".
          stopRecording();
        }
      };
      state.captureRequestPending = false;
      state.lastResumeAttempt = Date.now();
      return true;
    } catch (err) {
      console.error("Screen capture permission denied or failed:", err);
      // alert("Permission denied. You must grant screen recording permission to use the builder.");
      // Suppress alert to avoid spamming if lazy-load fails repeatedly? 
      // Or show a toast.
      showStatus("Screen capture permission denied.", "#b91c1c");
      state.captureRequestPending = false;
      state.lastResumeAttempt = Date.now();
      return false;
    }
  }

  // NOTE: This is now ASYNC
  async function captureScreenshot(highlightRect) {
    if (!state.mediaStream || !state.videoElement) {
      // Try to restart if missing? Or just fail.
      return null;
    }

    try {
      var video = state.videoElement;
      var width = video.videoWidth;
      var height = video.videoHeight;

      if (!width || !height) return null;

      var canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      var ctx = canvas.getContext('2d');

      // Draw current video frame
      ctx.drawImage(video, 0, 0, width, height);

      // Return data and metadata
      // Use JPEG to reduce payload size
      return {
        dataUrl: canvas.toDataURL('image/jpeg', 0.8),
        width: width,
        height: height,
        scale: width / window.innerWidth // Approximate scale factor (Video Width / Viewport Width)
      };
    } catch (err) {
      console.error('PathSmart Builder: Screenshot failed', err);
      return null;
    }
  }

  // --- 4. Event Capture Logic ---
  function getSelector(el) {
    if (!el) return '';
    // Simple robust selector strategy
    if (el.id) return '#' + el.id;

    var path = [];
    while (el && el.nodeType === Node.ELEMENT_NODE) {
      var selector = el.nodeName.toLowerCase();
      if (el.id) {
        selector = '#' + el.id;
        path.unshift(selector);
        break;
      } else {
        var sib = el, nth = 1;
        while (sib = sib.previousElementSibling) {
          if (sib.nodeName.toLowerCase() == selector) nth++;
        }
        if (nth != 1) selector += ":nth-of-type(" + nth + ")";
      }
      path.unshift(selector);
      el = el.parentNode;
    }
    return path.join(" > ");
  }

  function getRobustSelectors(el) {
    var primary = getSelector(el);
    var fallbacks = [];

    // 1. ID based
    if (el.id && ('#' + el.id) !== primary) {
      fallbacks.push('#' + el.id);
    }

    // 2. Class based (if unique)
    if (el.className && typeof el.className === 'string' && el.className.trim()) {
      var classes = el.className.trim().split(/\s+/);
      if (classes.length > 0) {
        var classSel = el.tagName.toLowerCase() + '.' + classes.join('.');
        try {
          if (document.querySelectorAll(classSel).length === 1) {
            fallbacks.push(classSel);
          }
        } catch (e) { }
      }
    }

    // 3. Attributes
    ['data-testid', 'aria-label', 'name', 'role', 'placeholder', 'href'].forEach(function (attr) {
      if (el.hasAttribute(attr)) {
        var val = el.getAttribute(attr);
        if (val) {
          // Escape quotes
          var safeVal = val.replace(/"/g, '\\"');
          var attrSel = '[' + attr + '="' + safeVal + '"]';
          try {
            if (document.querySelectorAll(attrSel).length === 1) {
              fallbacks.push(attrSel);
            }
          } catch (e) { }
        }
      }
    });

    // Ensure primary is in list if valid, or fallback to it
    if (fallbacks.indexOf(primary) === -1) {
      // fallbacks.push(primary); // No, primary is separate
    }

    return {
      primary: primary,
      fallbacks: fallbacks
    };
  }

  async function handleInteraction(e) {
    if (!state.isRecording) return;

    // Don't capture clicks on our own UI
    if (state.ui && state.ui.contains(e.target)) return;

    var target = e.target;
    var rect = target.getBoundingClientRect();
    var selData = getRobustSelectors(target);
    var selector = selData.primary;

    var highlightRect = {
      x: rect.left,
      y: rect.top,
      width: rect.width,
      height: rect.height
    };

    // Await the screenshot (from video stream)
    // Lazy capture: if stream is missing (e.g. after navigation), try to get it now
    if (!state.mediaStream) {
      console.log("Media stream missing, attempting to capture...");
      // This needs to be triggered by the user action (click), which it is.
      await startScreenCapture();
    }

    var capture = await captureScreenshot(highlightRect);
    var screenshotData = capture ? capture.dataUrl : null;

    // Prepare API Payload
    var stepId = uuidv4();
    state.stepCounter = (state.stepCounter || 0) + 1;
    saveState(); // Persist new counter
    var stepOrder = state.stepCounter;

    var payload = {
      stepId: stepId,
      sessionId: state.sessionId,
      stepOrder: stepOrder,
      primarySelector: selector,
      fallbackSelectors: selData.fallbacks.length > 0 ? selData.fallbacks : [selector],
      geometry: {
        relativeX: e.clientX,
        relativeY: e.clientY,
        elementWidth: rect.width,
        elementHeight: rect.height,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        scrollY: window.scrollY,
        // Enhanced geometry for review overlay
        elementX: rect.left,
        elementY: rect.top,
        imgWidth: capture ? capture.width : 0,
        imgHeight: capture ? capture.height : 0,
        imgScale: capture ? capture.scale : 1
      },
      elementMeta: {
        tag: target.tagName.toLowerCase(),
        id: target.id || '',
        classList: Array.from(target.classList),
        text: (target.innerText || '').substring(0, 100),
        ariaLabel: target.getAttribute('aria-label') || ''
      },
      screenshot: screenshotData, // Base64 string
      aiTitle: null,
      aiDescription: null,
      cfg: {
        selector_type: "css",
        primary_selector: selector,
        fallback_selectors: selData.fallbacks.length > 0 ? selData.fallbacks : [selector],
        confidence: 0.7
      },
      url: window.location.href
    };

    // Send API Request
    try {
      var res = await fetch(apiBase + '/on-screen/session/step', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      var json = await res.json();
      console.log('PathSmart Builder: Step Captured', { payload: payload, response: json });
      if (!json.success) {
        showToast('Step API did not confirm success.', 'error');
      }
    } catch (e) {
      console.error('Step API call failed', e);
      showToast('Step API call failed.', 'error');
    }

    // Flash effect on clicked element (Visual feedback matching the screenshot style)
    var flash = document.createElement('div');
    flash.style.position = 'absolute';
    flash.style.top = (rect.top + window.scrollY) + 'px';
    flash.style.left = (rect.left + window.scrollX) + 'px';
    flash.style.width = rect.width + 'px';
    flash.style.height = rect.height + 'px';
    // Orange Gradient Background
    flash.style.background = 'linear-gradient(to bottom right, rgba(249, 115, 22, 0.1), rgba(249, 115, 22, 0.2), rgba(249, 115, 22, 0.1))';
    // Orange Border
    flash.style.border = '2px solid #f97316';
    flash.style.pointerEvents = 'none';
    flash.style.zIndex = '2147483646';
    flash.style.transition = 'opacity 0.5s ease-out';
    flash.style.borderRadius = '4px'; // Slight rounding for polish
    document.body.appendChild(flash);

    setTimeout(function () {
      flash.style.opacity = '0';
      setTimeout(function () { if (flash.parentNode) flash.parentNode.removeChild(flash); }, 500);
    }, 400);
  }

  function handleNavigation() {
    if (!state.isRecording) return;
    state.events.push({
      type: 'navigation',
      timestamp: Date.now(),
      url: window.location.href,
      screenshot: null
    });
    if (state.isRecording && !state.mediaStream) {
      var now = Date.now();
      if (!state.captureRequestPending && now - state.lastResumeAttempt > 1200) {
        state.lastResumeAttempt = now;
        startScreenCapture().then(function (ok) {
          if (ok) {
            showStatus('Screen capture resumed.', '#16a34a');
          }
        }).catch(function () { });
      }
    }
  }

  // --- 5. Recording Control ---

  function createStartModal(onConfirm, onCancel) {
    if (document.getElementById('ps-start-modal')) return;
    var overlay = document.createElement('div');
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.backgroundColor = 'rgba(0,0,0,0.35)';
    overlay.style.display = 'flex';
    overlay.style.justifyContent = 'center';
    overlay.style.alignItems = 'center';
    overlay.style.zIndex = '2147483647';
    overlay.id = 'ps-start-modal';

    var modal = document.createElement('div');
    modal.style.backgroundColor = 'white';
    modal.style.padding = '24px';
    modal.style.borderRadius = '8px';
    modal.style.width = '400px';
    modal.style.boxShadow = '0 4px 6px rgba(0,0,0,0.1)';
    modal.style.fontFamily = 'system-ui, sans-serif';

    var title = document.createElement('h2');
    title.innerText = 'Start New Guide';
    title.style.marginTop = '0';
    title.style.marginBottom = '16px';
    title.style.fontSize = '20px';
    title.style.color = '#111827';

    var formGroup1 = document.createElement('div');
    formGroup1.style.marginBottom = '16px';
    var label1 = document.createElement('label');
    label1.innerText = 'Guide Title';
    label1.style.display = 'block';
    label1.style.marginBottom = '4px';
    label1.style.fontSize = '14px';
    label1.style.fontWeight = '500';
    var input1 = document.createElement('input');
    input1.type = 'text';
    input1.style.width = '100%';
    input1.style.padding = '8px';
    input1.style.border = '1px solid #d1d5db';
    input1.style.borderRadius = '4px';
    input1.style.boxSizing = 'border-box';
    formGroup1.appendChild(label1);
    formGroup1.appendChild(input1);

    var formGroup2 = document.createElement('div');
    formGroup2.style.marginBottom = '24px';
    var label2 = document.createElement('label');
    label2.innerText = 'Description';
    label2.style.display = 'block';
    label2.style.marginBottom = '4px';
    label2.style.fontSize = '14px';
    label2.style.fontWeight = '500';
    var input2 = document.createElement('textarea');
    input2.style.width = '100%';
    input2.style.padding = '8px';
    input2.style.border = '1px solid #d1d5db';
    input2.style.borderRadius = '4px';
    input2.style.boxSizing = 'border-box';
    input2.rows = '3';
    formGroup2.appendChild(label2);
    formGroup2.appendChild(input2);

    var btnContainer = document.createElement('div');
    btnContainer.style.display = 'flex';
    btnContainer.style.justifyContent = 'flex-end';
    btnContainer.style.gap = '12px';

    var cancelBtn = document.createElement('button');
    cancelBtn.innerText = 'Cancel';
    cancelBtn.style.padding = '8px 16px';
    cancelBtn.style.backgroundColor = 'white';
    cancelBtn.style.border = '1px solid #d1d5db';
    cancelBtn.style.borderRadius = '4px';
    cancelBtn.style.cursor = 'pointer';
    cancelBtn.onclick = function () {
      document.body.removeChild(overlay);
      if (onCancel) onCancel();
    };

    var startBtn = document.createElement('button');
    startBtn.innerText = 'Start Recording';
    startBtn.style.padding = '8px 16px';
    startBtn.style.backgroundColor = '#2563eb';
    startBtn.style.color = 'white';
    startBtn.style.border = 'none';
    startBtn.style.borderRadius = '4px';
    startBtn.style.cursor = 'pointer';
    startBtn.onclick = function () {
      var titleVal = input1.value;
      var descVal = input2.value;
      if (!titleVal) {
        showToast('Please enter a title', 'warning');
        return;
      }
      document.body.removeChild(overlay);
      if (onConfirm) onConfirm(titleVal, descVal);
    };

    btnContainer.appendChild(cancelBtn);
    btnContainer.appendChild(startBtn);

    modal.appendChild(title);
    modal.appendChild(formGroup1);
    modal.appendChild(formGroup2);
    modal.appendChild(btnContainer);
    overlay.appendChild(modal);

    document.body.appendChild(overlay);
    input1.focus();

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        if (onCancel) onCancel();
      }
    });
    function escHandler(e) {
      if (e.key === 'Escape') {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        document.removeEventListener('keydown', escHandler, true);
        if (onCancel) onCancel();
      }
    }
    document.addEventListener('keydown', escHandler, true);
  }

  async function startRecording(mainTitle, mainDescription) {
    if (state.isRecording) return;

    showStatus('Initializing recorder...', '#1d4ed8');

    var captured = await startScreenCapture();
    if (!captured) {
      showStatus('Screen recording permission required.', '#b91c1c');
      if (!state.permissionOverlayShown && !document.getElementById('ps-permission-overlay')) {
        state.permissionOverlayShown = true;
        var overlay = document.createElement('div');
        overlay.id = 'ps-permission-overlay';
        overlay.style.position = 'fixed';
        overlay.style.top = '0';
        overlay.style.left = '0';
        overlay.style.width = '100%';
        overlay.style.height = '100%';
        overlay.style.backgroundColor = 'rgba(0,0,0,0.5)';
        overlay.style.display = 'flex';
        overlay.style.justifyContent = 'center';
        overlay.style.alignItems = 'center';
        overlay.style.zIndex = '2147483647';
        var modal = document.createElement('div');
        modal.style.backgroundColor = 'white';
        modal.style.padding = '24px';
        modal.style.borderRadius = '8px';
        modal.style.width = '420px';
        modal.style.boxShadow = '0 4px 6px rgba(0,0,0,0.1)';
        modal.style.fontFamily = 'system-ui, sans-serif';
        var title = document.createElement('h2');
        title.innerText = 'Allow Screen Capture';
        title.style.marginTop = '0';
        title.style.marginBottom = '12px';
        title.style.fontSize = '18px';
        title.style.color = '#111827';
        var desc = document.createElement('p');
        desc.innerText = 'To record your guide steps, allow screen capture permission.';
        desc.style.margin = '0 0 16px 0';
        desc.style.fontSize = '14px';
        var btns = document.createElement('div');
        btns.style.display = 'flex';
        btns.style.justifyContent = 'flex-end';
        btns.style.gap = '12px';
        var allow = document.createElement('button');
        allow.innerText = 'Allow';
        allow.style.padding = '8px 16px';
        allow.style.backgroundColor = '#2563eb';
        allow.style.color = 'white';
        allow.style.border = 'none';
        allow.style.borderRadius = '4px';
        allow.style.cursor = 'pointer';
        allow.onclick = async function () {
          var ok = await startScreenCapture();
          if (ok) {
            if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
            state.permissionOverlayShown = false;
            state.permissionOverlayEl = null;
            showStatus('Permission granted.', '#16a34a');
          } else {
            showStatus('Permission required to proceed.', '#b91c1c');
          }
        };
        btns.appendChild(allow);
        modal.appendChild(title);
        modal.appendChild(desc);
        modal.appendChild(btns);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        state.permissionOverlayEl = overlay;
      }
      return;
    }

    // API: Start Session
    var sessionId = uuidv4();
    var startUrl = window.location.href;

    try {
      var payload = {
        sessionId: sessionId,
        product_id: productId,
        userId: userId,
        main_title: mainTitle,
        main_description: mainDescription
      };
      var res = await fetch(apiBase + '/on-screen/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      var json = await res.json();
      if (!json.success) {
        showToast('Start session API did not confirm success.', 'error');
      }
    } catch (e) {
      console.error('Start session API failed', e);
      showToast('Start session API call failed.', 'error');
    }

    state.isRecording = true;
    state.events = [];
    state.sessionId = sessionId;
    state.stepCounter = 0; // Initialize step counter
    state.main_title = mainTitle;
    state.main_description = mainDescription;
    saveState(); // Persist initial state

    // Attach Listeners
    document.addEventListener('click', handleInteraction, true); // Capture phase

    // Navigation listeners
    window.addEventListener('popstate', handleNavigation);
    window.addEventListener('hashchange', handleNavigation);
    // Monkey patch pushState/replaceState for SPA
    var originalPush = history.pushState;
    history.pushState = function () {
      originalPush.apply(history, arguments);
      handleNavigation();
    };
    var originalReplace = history.replaceState;
    history.replaceState = function () {
      originalReplace.apply(history, arguments);
      handleNavigation();
    };

    // Show UI
    state.ui = createUI();
    document.body.appendChild(state.ui);

    console.log('PathSmart Builder: Recording Started');
    showStatus('Recording started (Ctrl+Alt+G to stop).', '#16a34a');
    var existingStart = document.getElementById('ps-start-modal');
    if (existingStart && existingStart.parentNode) existingStart.parentNode.removeChild(existingStart);
    var existingPerm = document.getElementById('ps-permission-overlay');
    if (existingPerm && existingPerm.parentNode) existingPerm.parentNode.removeChild(existingPerm);
    state.permissionOverlayShown = false;
    state.permissionOverlayEl = null;
  }

  async function stopRecording() {
    if (!state.isRecording) return;

    showStatus('Recording stopped. Completing session...', '#f97316');
    state.isRecording = false;
    clearState(); // Clear persistence

    // Cleanup Listeners
    document.removeEventListener('click', handleInteraction, true);
    window.removeEventListener('popstate', handleNavigation);
    window.removeEventListener('hashchange', handleNavigation);

    // Stop Streams (Not used with html2canvas, but good to clean if any legacy exist)
    if (state.mediaStream) {
      state.mediaStream.getTracks().forEach(function (track) { track.stop(); });
      state.mediaStream = null;
    }
    if (state.videoElement && state.videoElement.parentNode) {
      state.videoElement.parentNode.removeChild(state.videoElement);
      state.videoElement = null;
    }
    if (state.canvasElement && state.canvasElement.parentNode) {
      state.canvasElement.parentNode.removeChild(state.canvasElement);
      state.canvasElement = null;
    }
    if (state.ui && state.ui.parentNode) {
      state.ui.parentNode.removeChild(state.ui);
      state.ui = null;
    }

    // API: Complete Session
    try {
      var payload = { sessionId: state.sessionId };
      var res = await fetch(apiBase + '/on-screen/session/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      var json = await res.json();
      if (!json.success) {
        showToast('Complete session API did not confirm success.', 'error');
      }
    } catch (e) {
      console.error('Complete session API failed', e);
      showToast('Complete session API call failed.', 'error');
    }

    console.log('PathSmart Builder: Recording Stopped.');

    // Redirect to Review Page
    var reviewUrl = apiBase + '/on-screen/session/' + state.sessionId + '/review';
    // If running in development with separate frontend/backend, adjust URL logic as needed
    // Assuming the review page is served from the same origin or configured via apiBase
    // Since the user environment has frontend at localhost:5173 and api at localhost:3000 potentially,
    // we might need to be careful. But let's assume apiBase points to the backend.
    // Wait, the review page is a frontend route.
    // If apiBase is the backend, we shouldn't redirect there for the review UI unless the backend serves it.
    // The user's previous request said: "redirect to this page" (SessionReview).
    // In React app, it is /on-screen/session/:sessionId/review.
    // We should redirect to window.location.origin + ... if it's the same app.
    // Or if this script is running on a different site, we need the frontend URL.
    // For now, let's assume it's part of the same app or the user provided the base URL.
    // Given the user is running a React app, likely localhost:5173.
    // I'll try to guess the frontend URL or just use window.location.origin if it looks like the app.

    // Fallback: use current origin + /pathsmart-admin/on-screen/session/...
    var baseAdmin = 'http://122.169.107.32:4501/pathsmart-admin';
    // Wait, the user's React code used: `${window.location.origin}/pathsmart-admin`
    // I will use that.
    window.location.href = baseAdmin + '/on-screen/session/' + state.sessionId + '/review';
  }

  // No longer needed: saveAndRedirect (merged into stopRecording)

  // --- 7. Editor Mode (PostMessage Support) ---
  function findTargetElement(step) {
    var candidates = [];

    // 1. CFG Selectors (Primary & Fallback)
    if (step.cfg) {
      if (step.cfg.primary_selector) candidates.push(step.cfg.primary_selector);
      if (step.cfg.fallback_selectors && Array.isArray(step.cfg.fallback_selectors)) {
        candidates = candidates.concat(step.cfg.fallback_selectors);
      }
    }

    // 2. Legacy Selectors
    if (step.primarySelector) candidates.push(step.primarySelector);
    if (step.fallbackSelectors && Array.isArray(step.fallbackSelectors)) {
      candidates = candidates.concat(step.fallbackSelectors);
    }

    // Try CSS/XPath selectors first
    for (var i = 0; i < candidates.length; i++) {
      var sel = candidates[i];
      if (!sel) continue;

      try {
        // CSS
        var el = document.querySelector(sel);
        if (el) return el;
      } catch (e) { }

      try {
        // XPath
        var res = document.evaluate(sel, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
        if (res.singleNodeValue) return res.singleNodeValue;
      } catch (e) { }
    }

    // 3. Text-based Fallback (User Request)
    if (step.elementMeta && step.elementMeta.text) {
      var text = step.elementMeta.text.trim();
      var tag = step.elementMeta.tag || '*';

      if (text) {
        var safeText = text.replace(/['"]/g, ""); // Simple clean

        // Try exact match first
        try {
          var xpath = "//" + tag + "[normalize-space(text())='" + safeText + "']";
          var res = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
          if (res.singleNodeValue) return res.singleNodeValue;
        } catch (e) { }

        // Try contains
        try {
          // split into words if long
          var words = text.split(/\s+/).filter(function (w) { return w.length > 3 }).slice(0, 3);
          if (words.length > 0) {
            var condition = words.map(function (w) {
              return "contains(text(), '" + w.replace(/['"]/g, "") + "')";
            }).join(' and ');
            var xpath = "//" + tag + "[" + condition + "]";
            var res = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
            if (res.singleNodeValue) return res.singleNodeValue;
          } else {
            // Short text
            var xpath = "//" + tag + "[contains(text(), '" + safeText + "')]";
            var res = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
            if (res.singleNodeValue) return res.singleNodeValue;
          }
        } catch (e) { }
      }
    }

    return null;
  }

  function previewStep(step) {
    var el = findTargetElement(step);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });

      // Remove existing highlights
      var existing = document.getElementById('ps-preview-highlight');
      if (existing) existing.parentNode.removeChild(existing);

      var rect = el.getBoundingClientRect();
      var highlight = document.createElement('div');
      highlight.id = 'ps-preview-highlight';
      highlight.style.position = 'absolute';
      highlight.style.top = (rect.top + window.scrollY) + 'px';
      highlight.style.left = (rect.left + window.scrollX) + 'px';
      highlight.style.width = rect.width + 'px';
      highlight.style.height = rect.height + 'px';
      highlight.style.boxShadow = '0 0 0 4px #3b82f6, 0 0 0 5000px rgba(0,0,0,0.5)'; // Spotlight effect
      highlight.style.zIndex = '2147483647';
      highlight.style.pointerEvents = 'none';
      highlight.style.borderRadius = '4px';
      highlight.style.transition = 'all 0.3s ease';

      // Tooltip
      var tooltip = document.createElement('div');
      tooltip.style.position = 'absolute';
      // Simple placement logic: top if enough space, else bottom
      if (rect.top > 150) {
        tooltip.style.bottom = '100%';
        tooltip.style.marginBottom = '12px';
      } else {
        tooltip.style.top = '100%';
        tooltip.style.marginTop = '12px';
      }
      tooltip.style.left = '50%';
      tooltip.style.transform = 'translateX(-50%)';
      tooltip.style.background = '#fff';
      tooltip.style.padding = '12px 16px';
      tooltip.style.borderRadius = '8px';
      tooltip.style.width = '280px';
      tooltip.style.boxShadow = '0 10px 15px -3px rgba(0,0,0,0.1), 0 4px 6px -2px rgba(0,0,0,0.05)';
      tooltip.style.border = '1px solid #e5e7eb';
      tooltip.style.fontFamily = 'system-ui, sans-serif';

      var title = document.createElement('h3');
      title.innerText = step.aiTitle || 'Step Title';
      title.style.margin = '0 0 4px 0';
      title.style.fontSize = '14px';
      title.style.fontWeight = '600';
      title.style.color = '#111827';

      var desc = document.createElement('p');
      desc.innerText = step.aiDescription || 'Step Description';
      desc.style.margin = '0';
      desc.style.fontSize = '13px';
      desc.style.color = '#4b5563';
      desc.style.lineHeight = '1.4';

      tooltip.appendChild(title);
      tooltip.appendChild(desc);
      highlight.appendChild(tooltip);

      document.body.appendChild(highlight);

      // Auto remove after 5 seconds
      setTimeout(function () {
        if (highlight.parentNode) highlight.parentNode.removeChild(highlight);
      }, 5000);

      showStatus('Previewing Step...', '#3b82f6');
    } else {
      showStatus('Element not found on this page.', '#ef4444');
    }
  }

  function initEditor(data) {
    state.editor.active = true;
    state.editor.mode = data.mode;
    state.editor.step = data.step;

    // Create Side Button (Back to Review)
    if (state.editor.ui && state.editor.ui.parentNode) {
      state.editor.ui.parentNode.removeChild(state.editor.ui);
    }

    var btn = document.createElement('button');
    btn.innerText = 'Back to Review';
    btn.style.position = 'fixed';
    btn.style.bottom = '20px';
    btn.style.right = '20px';
    btn.style.zIndex = '2147483647';
    btn.style.padding = '10px 20px';
    btn.style.background = '#0f172a';
    btn.style.color = 'white';
    btn.style.border = 'none';
    btn.style.borderRadius = '8px';
    btn.style.fontWeight = 'bold';
    btn.style.cursor = 'pointer';
    btn.style.boxShadow = '0 4px 6px rgba(0,0,0,0.1)';
    btn.onclick = function () {
      window.parent.postMessage({ type: 'PS_EDITOR_CLOSE' }, '*');
    };
    document.body.appendChild(btn);
    state.editor.ui = btn;

    // If editing, try to highlight the existing element
    if (data.mode === 'edit' && data.step) {
      var el = findTargetElement(data.step);

      if (el) {
        console.log('PathSmart: Element located via', el);
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });

        // Visual highlight with pulse
        var rect = el.getBoundingClientRect();
        var flash = document.createElement('div');
        flash.style.position = 'absolute';
        flash.style.top = (rect.top + window.scrollY) + 'px';
        flash.style.left = (rect.left + window.scrollX) + 'px';
        flash.style.width = rect.width + 'px';
        flash.style.height = rect.height + 'px';
        flash.style.border = '4px solid #ef4444';
        flash.style.boxShadow = '0 0 10px rgba(239, 68, 68, 0.5)';
        flash.style.zIndex = '2147483647';
        flash.style.pointerEvents = 'none';
        flash.style.transition = 'opacity 0.5s ease-in-out';

        // Add label
        var label = document.createElement('div');
        label.innerText = 'Current Target';
        label.style.position = 'absolute';
        label.style.top = '-25px';
        label.style.left = '0';
        label.style.background = '#ef4444';
        label.style.color = 'white';
        label.style.padding = '2px 6px';
        label.style.fontSize = '12px';
        label.style.fontWeight = 'bold';
        label.style.borderRadius = '2px';
        flash.appendChild(label);

        document.body.appendChild(flash);

        // Pulse effect
        var visible = true;
        var interval = setInterval(function () {
          visible = !visible;
          flash.style.opacity = visible ? '1' : '0.5';
        }, 500);

        // Remove after 5 seconds
        setTimeout(function () {
          clearInterval(interval);
          if (flash.parentNode) document.body.removeChild(flash);
        }, 5000);
      } else {
        // showStatus('Element not found on this page', '#ef4444');
        console.warn('PathSmart: Element not found');
      }
    }

    // Remove recorder listener if any
    document.removeEventListener('click', handleInteraction, true);
    // Add editor listener
    document.addEventListener('click', handleEditorInteraction, true);
  }

  async function handleEditorInteraction(e) {
    if (!state.editor.active) return;

    e.preventDefault();
    e.stopPropagation();

    // showStatus('Capturing update...', '#f59e0b');

    var target = e.target;
    var rect = target.getBoundingClientRect();
    var selData = getRobustSelectors(target);
    var selector = selData.primary;

    // Visual feedback for user
    var flash = document.createElement('div');
    flash.style.position = 'absolute';
    flash.style.top = (rect.top + window.scrollY) + 'px';
    flash.style.left = (rect.left + window.scrollX) + 'px';
    flash.style.width = rect.width + 'px';
    flash.style.height = rect.height + 'px';
    flash.style.border = '4px solid #f59e0b'; // Orange for capture
    flash.style.zIndex = '2147483647';
    flash.style.pointerEvents = 'none';
    flash.style.transition = 'all 0.3s ease';
    document.body.appendChild(flash);
    setTimeout(function () {
      flash.style.opacity = '0';
      setTimeout(function () { if (flash.parentNode) document.body.removeChild(flash); }, 300);
    }, 1000);

    var highlightRect = {
      x: rect.left,
      y: rect.top,
      width: rect.width,
      height: rect.height
    };

    // Ensure media stream
    if (!state.mediaStream) {
      await startScreenCapture();
    }

    var capture = await captureScreenshot(highlightRect);
    var screenshotData = capture ? capture.dataUrl : null;

    var payload = {
      primarySelector: selector,
      fallbackSelectors: selData.fallbacks.length > 0 ? selData.fallbacks : [selector],
      geometry: {
        relativeX: e.clientX,
        relativeY: e.clientY,
        elementWidth: rect.width,
        elementHeight: rect.height,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        scrollY: window.scrollY,
        elementX: rect.left,
        elementY: rect.top,
        imgWidth: capture ? capture.width : 0,
        imgHeight: capture ? capture.height : 0,
        imgScale: capture ? capture.scale : 1
      },
      elementMeta: {
        tag: target.tagName.toLowerCase(),
        id: target.id || '',
        classList: Array.from(target.classList),
        text: (target.innerText || '').substring(0, 100),
        ariaLabel: target.getAttribute('aria-label') || ''
      },
      screenshot: screenshotData,
      cfg: {
        selector_type: "css",
        primary_selector: selector,
        fallback_selectors: selData.fallbacks.length > 0 ? selData.fallbacks : [selector],
        confidence: 1
      },
      url: window.location.href
    };

    if (state.editor.mode === 'edit') {
      window.parent.postMessage({ type: 'PS_EDITOR_UPDATE', payload: payload }, '*');
      showStatus('Step Updated! Check Review Page.', '#16a34a');
    } else {
      window.parent.postMessage({ type: 'PS_EDITOR_NEW_STEP', payload: payload }, '*');
      showStatus('New Step Added! Check Review Page.', '#16a34a');
    }
  }

  // --- 8. Initialization ---
  function init() {
    // Check persistence
    var saved = loadState();
    if (saved && saved.isRecording && saved.sessionId) {
      console.log('PathSmart Builder: Restoring session', saved.sessionId);
      state.isRecording = true;
      state.sessionId = saved.sessionId;
      state.stepCounter = saved.stepCounter || 0;
      state.main_title = saved.main_title;
      state.main_description = saved.main_description;

      // Restore listeners and UI
      document.addEventListener('click', handleInteraction, true);
      window.addEventListener('popstate', handleNavigation);
      window.addEventListener('hashchange', handleNavigation);

      var originalPush = history.pushState;
      history.pushState = function () {
        originalPush.apply(history, arguments);
        handleNavigation();
      };
      var originalReplace = history.replaceState;
      history.replaceState = function () {
        originalReplace.apply(history, arguments);
        handleNavigation();
      };

      state.ui = createUI();
      document.body.appendChild(state.ui);

      showStatus('Recording resumed (Ctrl+Alt+G)', '#16a34a');
      // Note: We don't restore mediaStream here. It will be requested on first click.
    }

    // Listen for activation keys
    document.addEventListener('keydown', function (e) {
      if (e.ctrlKey && e.altKey && (e.code === 'KeyG' || e.key === 'g' || e.key === 'G')) {
        e.preventDefault();
        if (state.isRecording) {
          stopRecording();
        } else {
          createStartModal(function (title, desc) {
            startRecording(title, desc);
          });
        }
      }
    });

    // Listen for Editor Messages
    window.addEventListener('message', function (event) {
      var data = event.data;
      if (!data || !data.type) return;
      if (data.type === 'PS_EDITOR_INIT') {
        initEditor(data);
      } else if (data.type === 'PS_PREVIEW_STEP') {
        // Check if guide runner is available
        if (window.PathSmartGuideRunner && typeof window.PathSmartGuideRunner.start === 'function') {
          // Pass directly to runner logic (which listens to same message now, or we call it)
          // Since we modified runner to listen to PS_PREVIEW_STEP, we might not need to do anything if they share window.
          // But typically builder and runner are siblings or builder loads runner?
          // If they are in same window context (iframe), the runner listener will catch it.
          // If runner is not loaded, we should warn?
          console.log("Builder received preview request, runner should handle it.");
        } else {
          // Try to dynamically load runner if missing?
          // For now, just log
          console.warn("PathSmart Guide Runner not found for preview.");
        }
      }
    });

    console.log('PathSmart Builder SDK Initialized. Press Ctrl+Alt+G to start recording.');
    showStatus('PathSmart Builder ready (Ctrl+Alt+G)', '#111827');

    setTimeout(function () {
      var saved = loadState();
      if (saved && saved.isRecording && !state.mediaStream) {
        var now = Date.now();
        if (!state.captureRequestPending && now - state.lastResumeAttempt > 1200) {
          state.lastResumeAttempt = now;
          startScreenCapture().then(function (ok) {
            if (ok) {
              showStatus('Screen capture resumed.', '#16a34a');
            }
          }).catch(function () { });
        }
      }
    }, 800);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }

})();
