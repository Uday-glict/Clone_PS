(function () {
  // --- Configuration ---
  var script = document.currentScript || document.querySelector('script[data-pathsmart-sdk]');
  var rawApiUrl = (script && script.getAttribute('data-api-url')) || 'http://localhost:8080';
  
  var config = {
    productId: (script && script.getAttribute('data-product-id')) || '',
    apiUrl: rawApiUrl.replace(/[`\s]/g, ''), // Clean backticks and whitespace
    title: (script && script.getAttribute('data-title')) || 'PathSmart Assistant',
    primaryColor: (script && script.getAttribute('data-primary-color')) || '#000000',
  };

  // --- Guide Progress Persistence ---
  var GUIDE_STORAGE_KEY = 'ps_sdk_guide_steps';
  var GUIDE_INDEX_KEY = 'ps_sdk_guide_index';
  var GUIDE_STATUS_KEY = 'ps_sdk_guide_status';
  var GUIDE_TOUR_ID_KEY = 'ps_sdk_guide_tour_id';

  function saveGuideSession(steps, index, tourId) {
    try {
      localStorage.setItem(GUIDE_STORAGE_KEY, JSON.stringify(steps || []));
      localStorage.setItem(GUIDE_INDEX_KEY, String(index || 0));
      localStorage.setItem(GUIDE_STATUS_KEY, 'in_progress');
      if (tourId) localStorage.setItem(GUIDE_TOUR_ID_KEY, tourId);
    } catch (e) {}
  }

  function clearGuideSession(markCompleted) {
    try {
      localStorage.removeItem(GUIDE_STORAGE_KEY);
      localStorage.removeItem(GUIDE_INDEX_KEY);
      localStorage.removeItem(GUIDE_TOUR_ID_KEY);
      localStorage.setItem(GUIDE_STATUS_KEY, markCompleted ? 'completed' : '');
    } catch (e) {}
  }

  function maybeResumeGuide() {
    try {
      if (!window.PathSmartGuideRunner) return;

      var status = localStorage.getItem(GUIDE_STATUS_KEY);
      if (status !== 'in_progress') return;

      var raw = localStorage.getItem(GUIDE_STORAGE_KEY);
      if (!raw) return;
      var steps = JSON.parse(raw) || [];
      if (!Array.isArray(steps) || !steps.length) return;

      var currentIndex = 0;

      var tourId = localStorage.getItem(GUIDE_TOUR_ID_KEY) || '';
      if (tourId) {
        var progressKey = 'guide_progress_' + tourId;
        var progressRaw = localStorage.getItem(progressKey);
        if (progressRaw !== null && progressRaw !== undefined) {
          var progressVal = parseInt(progressRaw, 10);
          if (!isNaN(progressVal) && progressVal >= 0) {
            currentIndex = progressVal;
          }
        }
      }

      if (currentIndex === 0) {
        var storedIndex = parseInt(localStorage.getItem(GUIDE_INDEX_KEY) || '0', 10);
        if (!isNaN(storedIndex) && storedIndex >= 0) {
          currentIndex = storedIndex;
        }
      }

      if (currentIndex < 0) currentIndex = 0;
      if (currentIndex >= steps.length) currentIndex = steps.length - 1;

      window.PathSmartGuideRunner.start({ steps: steps });
      if (currentIndex > 0) {
        window.PathSmartGuideRunner.goToStep(currentIndex);
      }
      try { localStorage.setItem(GUIDE_INDEX_KEY, String(currentIndex)); } catch (err) {}
    } catch (e) {}
  }

  // --- State ---
  var state = {
    isOpen: false,
    activeTab: 'guide', // 'guide' | 'chat'
    tours: [],
    messages: [{ role: 'system', content: 'Hello! How can I help you today?' }],
    isLoadingTours: false,
    productStatus: 'loading', // 'loading' | 'active' | 'inactive' | 'error'
    productName: ''
  };

  // --- DOM Elements ---
  var container, fab, windowEl, contentEl;

  // --- Initialization ---
  function init() {
    // Ensure body exists
    if (!document.body) {
        window.addEventListener('DOMContentLoaded', init);
        return;
    }
    
    injectStyles();
    createUI();
    loadRunner();
    window.addEventListener('message', function (e) {
      var t = e && e.data && e.data.type;
      if (!t) return;
      if (t === 'PATHSMART_RUNNER_READY') {
        maybeResumeGuide();
      }
      if (t === 'PATHSMART_STEP_CHANGED') {
        var p = e.data.payload || {};
        if (typeof p.index === 'number') {
          try { localStorage.setItem(GUIDE_INDEX_KEY, String(p.index)); } catch (err) {}
          try {
            var tourId = localStorage.getItem(GUIDE_TOUR_ID_KEY) || '';
            if (tourId) {
              var stepNo = p.index + 1;
              localStorage.setItem('guide_progress_' + tourId, String(stepNo));
            }
          } catch (err2) {}
        }
      }
      if (t === 'PATHSMART_GUIDE_STOPPED') {
        clearGuideSession(true);
      }
    });
    fetchProductDetails(); // First check product status
    fetchTours();
  }

  function loadRunner() {
    if (document.getElementById('pathsmart-runner-script')) return;
    var s = document.createElement('script');
    s.id = 'pathsmart-runner-script';
    
    // Determine base URL from the SDK script location to load runner from same place
    var sdkScript = document.currentScript || document.querySelector('script[data-pathsmart-sdk]');
    var sdkBaseUrl = '';
    if (sdkScript && sdkScript.src) {
        sdkBaseUrl = sdkScript.src.substring(0, sdkScript.src.lastIndexOf('/'));
    }

    // Load runner from same location as SDK, or fallback to root
    s.src = (sdkBaseUrl ? sdkBaseUrl : '') + '/pathsmart-guide-runner.js';
    
    s.onerror = function() {
        console.warn('PathSmart SDK: Could not load runner, trying API URL as fallback...');
        s.src = config.apiUrl + '/pathsmart-guide-runner.js';
    };
    document.head.appendChild(s);
  }

  function injectStyles() {
    // Primary color from config or default blue (HSL 209, 100%, 52%) -> #0091FF approx
    var primary = config.primaryColor === '#000000' ? '#0ea5e9' : config.primaryColor; // Default to Sky Blue if black
    
    var css = `
      :root {
        --ps-primary: ${primary};
        --ps-bg: #ffffff;
        --ps-text: #0f172a;
        --ps-muted: #64748b;
        --ps-border: #e2e8f0;
        --ps-radius: 16px;
        --ps-shadow: 0 10px 40px -10px rgba(0,0,0,0.2);
        --ps-font: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      }

      #pathsmart-sdk-container {
        position: fixed;
        bottom: 24px;
        right: 24px;
        z-index: 2147483648;
        font-family: var(--ps-font);
        color: var(--ps-text);
        line-height: 1.5;
      }

      /* FAB Button */
      #pathsmart-fab {
        width: 60px;
        height: 60px;
        border-radius: 50%;
        background: linear-gradient(135deg, var(--ps-primary), #3b82f6);
        box-shadow: 0 4px 15px rgba(0, 0, 0, 0.2);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        position: relative;
        overflow: hidden;
      }
      #pathsmart-fab:hover {
        transform: scale(1.1) rotate(5deg);
        box-shadow: 0 8px 25px rgba(0, 0, 0, 0.3);
      }
      #pathsmart-fab:active { transform: scale(0.95); }
      #pathsmart-fab svg { color: white; width: 28px; height: 28px; transition: transform 0.3s; }
      #pathsmart-fab.open svg { transform: rotate(45deg); }

      /* Pulse Animation */
      #pathsmart-fab::after {
        content: '';
        position: absolute;
        top: -50%;
        left: -50%;
        width: 200%;
        height: 200%;
        background: radial-gradient(circle, rgba(255,255,255,0.3) 0%, transparent 60%);
        opacity: 0;
        transform: scale(0.5);
        transition: opacity 0.3s, transform 0.3s;
      }
      #pathsmart-fab:hover::after {
        opacity: 1;
        transform: scale(1);
      }

      /* Main Window */
      #pathsmart-window {
        position: absolute;
        bottom: 80px;
        right: 0;
        width: 380px;
        height: 600px;
        background: rgba(255, 255, 255, 0.95);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border-radius: var(--ps-radius);
        box-shadow: var(--ps-shadow);
        display: none;
        flex-direction: column;
        overflow: hidden;
        border: 1px solid rgba(255,255,255,0.2);
        transform-origin: bottom right;
        animation: ps-scale-in 0.3s cubic-bezier(0.16, 1, 0.3, 1);
      }

      @keyframes ps-scale-in {
        from { opacity: 0; transform: scale(0.9) translateY(20px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }

      /* Header */
      .ps-header {
        padding: 20px;
        background: linear-gradient(to right, #f8fafc, #ffffff);
        border-bottom: 1px solid var(--ps-border);
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .ps-title {
        font-weight: 700;
        font-size: 16px;
        display: flex;
        align-items: center;
        color: #1e293b;
      }
      .ps-close {
        width: 28px;
        height: 28px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        cursor: pointer;
        color: var(--ps-muted);
        transition: background 0.2s;
        font-size: 20px;
      }
      .ps-close:hover { background: #f1f5f9; color: var(--ps-text); }

      /* Status Indicator */
      .ps-status-indicator {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        margin-right: 10px;
        display: inline-block;
        box-shadow: 0 0 0 2px rgba(255,255,255,0.5);
      }
      .ps-status-active { background-color: #22c55e; box-shadow: 0 0 0 2px #dcfce7; }
      .ps-status-inactive { background-color: #ef4444; box-shadow: 0 0 0 2px #fee2e2; }
      .ps-status-loading { background-color: #eab308; box-shadow: 0 0 0 2px #fef9c3; }

      /* Tabs */
      .ps-tabs {
        display: flex;
        padding: 4px 16px 0;
        background: #f8fafc;
        border-bottom: 1px solid var(--ps-border);
      }
      .ps-tab {
        padding: 12px 20px;
        cursor: pointer;
        font-size: 14px;
        font-weight: 600;
        color: var(--ps-muted);
        position: relative;
        transition: color 0.2s;
      }
      .ps-tab:hover { color: var(--ps-text); }
      .ps-tab.active { color: var(--ps-primary); }
      .ps-tab.active::after {
        content: '';
        position: absolute;
        bottom: -1px;
        left: 0;
        width: 100%;
        height: 2px;
        background: var(--ps-primary);
        border-radius: 2px 2px 0 0;
      }

      /* Content Area */
      .ps-content {
        flex: 1;
        overflow-y: auto;
        padding: 16px;
        background: #f8fafc; /* Light gray bg for content */
      }
      /* Scrollbar */
      .ps-content::-webkit-scrollbar { width: 6px; }
      .ps-content::-webkit-scrollbar-track { background: transparent; }
      .ps-content::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 3px; }

      /* Tour Items */
      .ps-tour-item {
        padding: 16px;
        background: white;
        border: 1px solid transparent;
        border-radius: 12px;
        margin-bottom: 12px;
        cursor: pointer;
        transition: all 0.2s;
        display: flex;
        align-items: center;
        justify-content: space-between;
        box-shadow: 0 1px 3px rgba(0,0,0,0.05);
        animation: ps-fade-in 0.4s ease forwards;
        opacity: 0;
        transform: translateY(10px);
      }
      .ps-tour-item:hover {
        border-color: var(--ps-primary);
        box-shadow: 0 4px 12px rgba(0,0,0,0.05);
        transform: translateY(-1px);
      }
      .ps-tour-name { font-weight: 600; font-size: 15px; color: #334155; }
      .ps-tour-desc { font-size: 13px; color: #94a3b8; margin-top: 4px; }
      .ps-tour-icon-box {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        background: #f0f9ff;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--ps-primary);
      }
      
      @keyframes ps-fade-in {
        to { opacity: 1; transform: translateY(0); }
      }

      /* Chat */
      .ps-chat-messages {
        height: 100%;
        display: flex;
        flex-direction: column;
        gap: 16px;
        padding-bottom: 20px;
      }
      .ps-message {
        padding: 12px 16px;
        border-radius: 16px;
        max-width: 85%;
        font-size: 14px;
        line-height: 1.5;
        box-shadow: 0 1px 2px rgba(0,0,0,0.05);
        animation: ps-msg-in 0.3s cubic-bezier(0.2, 0.9, 0.3, 1);
      }
      @keyframes ps-msg-in {
        from { opacity: 0; transform: translateY(10px) scale(0.95); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      .ps-message.system {
        background: white;
        color: #334155;
        align-self: flex-start;
        border-bottom-left-radius: 4px;
      }
      .ps-message.user {
        background: var(--ps-primary);
        color: white;
        align-self: flex-end;
        border-bottom-right-radius: 4px;
        box-shadow: 0 4px 10px rgba(14, 165, 233, 0.2);
      }
      
      .ps-chat-input-area {
        padding: 16px;
        background: white;
        border-top: 1px solid var(--ps-border);
        display: flex;
        gap: 10px;
        align-items: center;
      }
      .ps-chat-input {
        flex: 1;
        padding: 12px 16px;
        border: 1px solid var(--ps-border);
        border-radius: 24px;
        outline: none;
        font-size: 14px;
        transition: border 0.2s, box-shadow 0.2s;
        background: #f8fafc;
      }
      .ps-chat-input:focus {
        border-color: var(--ps-primary);
        background: white;
        box-shadow: 0 0 0 3px rgba(14, 165, 233, 0.1);
      }
      .ps-send-btn {
        width: 40px;
        height: 40px;
        border-radius: 50%;
        background: var(--ps-primary);
        color: white;
        border: none;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.2s;
        box-shadow: 0 2px 5px rgba(0,0,0,0.1);
      }
      .ps-send-btn:hover { transform: scale(1.05); }
      .ps-send-btn svg { width: 18px; height: 18px; margin-left: -2px; }
    `;
    var style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
  }

  function createUI() {
    container = document.createElement('div');
    container.id = 'pathsmart-sdk-container';

    // FAB
    fab = document.createElement('div');
    fab.id = 'pathsmart-fab';
    fab.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>`;
    fab.onclick = toggleWindow;

    // Window
    windowEl = document.createElement('div');
    windowEl.id = 'pathsmart-window';
    windowEl.innerHTML = `
      <div class="ps-header">
        <div class="ps-title" id="ps-window-title">
            <span class="ps-status-indicator ps-status-loading" id="ps-status-dot" title="Loading Status..."></span>
            ${config.title}
        </div>
        <div class="ps-close" onclick="document.getElementById('pathsmart-window').style.display='none'">&times;</div>
      </div>
      <div class="ps-tabs">
        <div class="ps-tab active" data-tab="guide">Guides</div>
        <div class="ps-tab" data-tab="chat">AI Chat</div>
      </div>
      <div class="ps-content" id="ps-content-area"></div>
    `;

    container.appendChild(windowEl);
    container.appendChild(fab);
    document.body.appendChild(container);

    // Tab Listeners
    var tabs = windowEl.querySelectorAll('.ps-tab');
    tabs.forEach(t => t.onclick = function() {
      tabs.forEach(x => x.classList.remove('active'));
      this.classList.add('active');
      state.activeTab = this.getAttribute('data-tab');
      renderContent();
    });
  }

  function toggleWindow() {
    state.isOpen = !state.isOpen;
    windowEl.style.display = state.isOpen ? 'flex' : 'none';
    if (state.isOpen) {
        fab.classList.add('open');
        renderContent();
    } else {
        fab.classList.remove('open');
    }
  }

  function renderContent() {
    var area = document.getElementById('ps-content-area');
    area.innerHTML = '';

    if (state.activeTab === 'guide') {
      renderGuideTab(area);
    } else {
      renderChatTab(area);
    }
  }

  function renderGuideTab(area) {
    if (state.isLoadingTours) {
      area.innerHTML = `
        <div style="text-align:center; padding: 40px; color: #94a3b8;">
            <svg class="ps-spinner" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="animation: spin 1s linear infinite;"><path d="M21 12a9 9 0 1 1-6.219-8.56"></path></svg>
            <div style="margin-top: 10px; font-size: 14px;">Loading guides...</div>
            <style>@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }</style>
        </div>`;
      return;
    }

    if (state.tours.length === 0) {
      area.innerHTML = `
        <div style="text-align:center; padding: 40px; color: #94a3b8;">
            <div style="margin-bottom: 10px;">
                <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#e2e8f0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            </div>
            <div>No guides found for this product.</div>
        </div>`;
      return;
    }

    state.tours.forEach((tour, index) => {
      var item = document.createElement('div');
      item.className = 'ps-tour-item';
      item.style.animationDelay = (index * 0.05) + 's'; // Staggered animation
      
      item.innerHTML = `
        <div style="flex:1">
          <div class="ps-tour-name">${tour.tour_name || tour.name}</div>
          <div class="ps-tour-desc">${tour.tour_goal || tour.description || 'No description available'}</div>
        </div>
        <div class="ps-tour-icon-box">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
        </div>
      `;
      item.onclick = function() {
        startTour(tour.tour_id || tour.id, tour.type);
      };
      area.appendChild(item);
    });
  }

  function renderChatTab(area) {
    area.style.display = 'flex';
    area.style.flexDirection = 'column';
    area.style.padding = '0'; // Custom padding for chat layout
    
    var msgContainer = document.createElement('div');
    msgContainer.className = 'ps-content ps-chat-messages';
    
    state.messages.forEach(msg => {
      var d = document.createElement('div');
      d.className = 'ps-message ' + msg.role;
      d.textContent = msg.content;
      msgContainer.appendChild(d);
    });

    var inputArea = document.createElement('div');
    inputArea.className = 'ps-chat-input-area';
    inputArea.innerHTML = `
      <input type="text" class="ps-chat-input" placeholder="Ask AI..." />
      <button class="ps-send-btn">
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
      </button>
    `;

    var input = inputArea.querySelector('input');
    var btn = inputArea.querySelector('button');

    function send() {
      var txt = input.value.trim();
      if (!txt) return;
      state.messages.push({ role: 'user', content: txt });
      input.value = '';
      renderContent(); // Re-render to show new message
      
      // Mock AI Response
      setTimeout(() => {
        state.messages.push({ role: 'system', content: 'I am a simulated AI assistant. I can help you find guides or answer questions about this page.' });
        renderContent();
      }, 1000);
    }

    btn.onclick = send;
    input.onkeypress = function(e) { if (e.key === 'Enter') send(); };

    area.appendChild(msgContainer);
    area.appendChild(inputArea);
    
    // Scroll to bottom
    msgContainer.scrollTop = msgContainer.scrollHeight;
  }

  function fetchProductDetails() {
    if (!config.productId) {
        updateStatus('inactive');
        return;
    }

    var url = `${config.apiUrl}/products/${config.productId}`;
    fetch(url)
      .then(r => r.json())
      .then(res => {
        // Parse logic based on known API structure
        var data = res.data;
        var product = Array.isArray(data) ? data[0] : (data || res);
        
        if (product) {
             state.productName = product.product_name || product.name || '';
             // Check status logic
             var isActive = product.is_active === true || product.status === 'active';
             state.productStatus = isActive ? 'active' : 'inactive';
             
             updateStatus(state.productStatus);
             
             // Optional: Update title with product name
             if (state.productName) {
                 var titleEl = document.getElementById('ps-window-title');
                 if (titleEl) {
                     // Keep the dot
                     titleEl.innerHTML = `<span class="ps-status-indicator ps-status-${state.productStatus}" id="ps-status-dot" title="${state.productStatus.toUpperCase()}"></span> ${state.productName}`;
                 }
             }
        } else {
            updateStatus('error');
        }
      })
      .catch(err => {
          console.error('PathSmart SDK: Failed to fetch product', err);
          updateStatus('error');
      });
  }

  function updateStatus(status) {
      state.productStatus = status;
      var dot = document.getElementById('ps-status-dot');
      if (dot) {
          dot.className = `ps-status-indicator ps-status-${status}`;
          dot.title = `SDK Status: ${status.toUpperCase()}`;
      }
  }

  function fetchTours() {
    if (!config.productId) return;
    state.isLoadingTours = true;
    
    var url = `${config.apiUrl}/tours/product_id/${config.productId}`;
    
    fetch(url)
      .then(r => r.json())
      .then(data => {
        state.tours = Array.isArray(data) ? data : (data.data || []);
        state.isLoadingTours = false;
        if (state.isOpen && state.activeTab === 'guide') renderContent();
      })
      .catch(err => {
        console.error('PathSmart SDK: Failed to fetch tours', err);
        // Fallback Mock Data for demo
        state.tours = [
          { id: '1', name: 'Welcome Tour', description: 'Get started with the platform' },
          { id: '2', name: 'Feature Highlight', description: 'Check out new features' }
        ];
        state.isLoadingTours = false;
        if (state.isOpen && state.activeTab === 'guide') renderContent();
      });
  }

  function startTour(tourId, tourType) {
    if (!tourId) {
        console.error('No tour ID provided');
        return;
    }

    // If type is not provided, try to find it from state
    if (!tourType) {
        var found = state.tours.find(t => (t.tour_id === tourId || t.id === tourId));
        if (found) tourType = found.type;
    }

    var typeParam = tourType || 'MANUAL-GUIDE';
    var url = `${config.apiUrl}/tour-steps/${tourId}/${typeParam}`;
    
    // Show temporary loading state if desired, or just proceed
    // We can change the FAB icon to spinner temporarily?
    // For now, let's just fetch.
    
    fetch(url)
        .then(r => r.json())
        .then(res => {
            if (res.status && Array.isArray(res.data)) {
                var steps = res.data.map(function (s) {
                    var cfg = s.display_css;
                    if (typeof cfg === 'string') {
                        try { cfg = JSON.parse(cfg); } catch(e) { console.error('Failed to parse display_css', e); cfg = {}; }
                    }

                    return {
                        title: s.title || '',
                        description: s.description || '',
                        target_url: s.target_url || '',
                        display_type: s.display_type || 'tooltip',
                        tour_steps_id: s.tour_steps_id || s.id || '',
                        step_order: typeof s.step_order === 'number' ? s.step_order : 0,
                        method_describe: s.method_describe || '',
                        cfg: cfg || {}
                    };
                }).sort(function (a, b) { return (a.step_order || 0) - (b.step_order || 0); });
                
                if (window.PathSmartGuideRunner) {
                    // Close SDK window so the user can see the tour
                    if (state.isOpen) toggleWindow();
                    saveGuideSession(steps, 0, tourId);
                    window.PathSmartGuideRunner.start({ steps: steps });
                } else {
                    console.error('PathSmart Guide Runner not found.');
                    // Retry once after a delay?
                    setTimeout(() => {
                        if (window.PathSmartGuideRunner) {
                             if (state.isOpen) toggleWindow();
                             window.PathSmartGuideRunner.start({ steps: steps });
                        } else {
                            alert('Guide system is still loading. Please try again.');
                        }
                    }, 1000);
                }
            } else {
                console.warn('No steps found or invalid response', res);
                alert('Could not start guide: No steps found.');
            }
        })
        .catch(err => {
            console.error('Failed to fetch tour steps', err);
            alert('Error starting guide. Please check your connection.');
        });
  }

  // Start
  if (document.readyState === 'complete') {
    init();
  } else {
    window.addEventListener('load', init);
  }

})();
