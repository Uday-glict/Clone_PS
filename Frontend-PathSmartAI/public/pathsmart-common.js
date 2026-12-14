(function () {
  // 1. Configuration & Constants
  var s = document.currentScript || document.querySelector('script[data-pathsmart-common]');
  
  // Base Config
  var apiBase = (s && (s.getAttribute('data-api-url') || s.getAttribute('data-api'))) || 'https://api.pathsmart.ai';
  var productId = (s && s.getAttribute('data-product-id')) || '';
  var userId = (s && s.getAttribute('data-user-id')) || '';
  var token = (s && s.getAttribute('data-token')) || '';
  var primaryColor = (s && s.getAttribute('data-primary-color')) || '#020617';
  
  // Feature Flags
  var enableGuide = (s && s.getAttribute('data-enable-guide')) === 'true';
  var enableBuilder = (s && s.getAttribute('data-enable-builder')) === 'true';
  var enablePicker = (s && s.getAttribute('data-enable-picker')) === 'true';
  var enableWidget = (s && s.getAttribute('data-enable-widget')) !== 'false'; // Default true
  
  // Specific Configs
  var tourId = (s && s.getAttribute('data-tour-id')) || '';
  var tourType = (s && s.getAttribute('data-tour-type')) || 'ONSCREEN-GUIDE';
  var autoStart = (s && s.getAttribute('data-auto-start')) || 'false';
  var position = (s && s.getAttribute('data-position')) || 'bottom-right';
  var offset = parseInt((s && s.getAttribute('data-offset')) || '20', 10);
  
  // Advanced Spacing
  var margin = parseInt((s && s.getAttribute('data-margin')) || '0', 10);
  var marginTop = parseInt((s && s.getAttribute('data-margin-top')) || '0', 10);
  var marginBottom = parseInt((s && s.getAttribute('data-margin-bottom')) || '0', 10);
  var marginLeft = parseInt((s && s.getAttribute('data-margin-left')) || '0', 10);
  var marginRight = parseInt((s && s.getAttribute('data-margin-right')) || '0', 10);

  var padding = parseInt((s && s.getAttribute('data-padding')) || '0', 10);
  var paddingTop = parseInt((s && s.getAttribute('data-padding-top')) || '0', 10);
  var paddingBottom = parseInt((s && s.getAttribute('data-padding-bottom')) || '0', 10);
  var paddingLeft = parseInt((s && s.getAttribute('data-padding-left')) || '0', 10);
  var paddingRight = parseInt((s && s.getAttribute('data-padding-right')) || '0', 10);

  // Helper: Get Base URL of current script
  var scriptUrl = new URL((s && s.src) || location.href);
  var baseUrl = scriptUrl.origin + scriptUrl.pathname.replace(/\/[^/]*$/, '');

  // Helper: Inject Script
  function injectScript(filename, attributes) {
    var script = document.createElement('script');
    script.src = baseUrl + '/' + filename;
    script.async = true;
    
    // Copy/Set attributes
    if (attributes) {
      for (var key in attributes) {
        if (attributes.hasOwnProperty(key)) {
          script.setAttribute(key, attributes[key]);
        }
      }
    }
    
    document.head.appendChild(script);
    console.log('[PathSmart] Injected ' + filename);
  }

  // 2. Dynamic SDK Injection
  
  // A. Guide Runner
  if (enableGuide) {
    var runnerEndpoint = (s && s.getAttribute('data-endpoint')) || '';
    if (!runnerEndpoint && tourId) {
        runnerEndpoint = 'tour-steps/' + tourId + '/' + tourType;
    }

    injectScript('pathsmart-guide-runner.js', {
      'data-guide-runner': '',
      'data-api': apiBase,
      'data-token': token,
      'data-tour-id': tourId,
      'data-user-id': userId,
      'data-auto-start': autoStart,
      // If endpoint is dynamic based on tourId/userId, let runner handle it or pass it if provided
      'data-endpoint': runnerEndpoint
    });
  }

  // B. On-Screen Builder
  if (enableBuilder) {
    injectScript('pathsmart-onscreen-guide-builder.js', {
      'data-pathsmart-builder': '',
      'data-api-url': apiBase,
      'data-token': token,
      'data-product-id': productId,
      'data-user-id': userId
    });
  }

  // C. Picker (Placeholder)
  if (enablePicker) {
    injectScript('pathsmart-picker.js', {
      'data-pathsmart-picker': '',
      'data-api-url': apiBase
    });
  }

  // 3. Widget Implementation (PathSmart Assistant)
  if (enableWidget) {
    // Inject CSS
    var css = `
      .ps-widget-launcher {
        position: fixed;
        width: 56px;
        height: 56px;
        border-radius: 50%;
        background: ${primaryColor};
        color: white;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 2147483640;
        transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      }
      .ps-widget-launcher:hover {
        transform: scale(1.05);
      }
      .ps-widget-launcher svg {
        width: 28px;
        height: 28px;
      }
      
      .ps-widget-popup {
        position: fixed;
        width: 360px;
        background: white;
        border-radius: 16px;
        box-shadow: 0 10px 40px rgba(0,0,0,0.1);
        z-index: 2147483641;
        overflow: hidden;
        opacity: 0;
        transform: scale(0.95);
        pointer-events: none;
        transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
        border: 1px solid rgba(0,0,0,0.08);
      }
      .ps-widget-popup.open {
        opacity: 1;
        transform: scale(1);
        pointer-events: auto;
      }
      
      .ps-widget-header {
        padding: 20px 24px;
        background: ${primaryColor};
        color: white;
      }
      .ps-widget-title {
        font-size: 18px;
        font-weight: 600;
        margin-bottom: 4px;
      }
      .ps-widget-subtitle {
        font-size: 13px;
        opacity: 0.8;
      }
      
      .ps-widget-body {
        padding: 16px;
      }
      
      .ps-menu-item {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 16px;
        border-radius: 12px;
        cursor: pointer;
        transition: background 0.2s;
        color: #1f2937;
        text-decoration: none;
      }
      .ps-menu-item:hover {
        background: #f3f4f6;
      }
      .ps-menu-icon {
        width: 36px;
        height: 36px;
        border-radius: 8px;
        background: #e0f2fe;
        color: #0284c7;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .ps-menu-content {
        flex: 1;
      }
      .ps-menu-title {
        font-weight: 500;
        font-size: 14px;
        color: #111827;
      }
      .ps-menu-desc {
        font-size: 12px;
        color: #6b7280;
      }
      
      .ps-search-box {
        margin: 0 16px 16px;
        padding: 12px;
        background: #f9fafb;
        border: 1px solid #e5e7eb;
        border-radius: 8px;
        display: flex;
        align-items: center;
        gap: 8px;
        color: #6b7280;
        font-size: 14px;
        cursor: text;
      }
      .ps-search-box:hover {
        border-color: #d1d5db;
      }
      
      .ps-widget-footer {
        padding: 12px;
        border-top: 1px solid #f3f4f6;
        text-align: center;
        font-size: 11px;
        color: #9ca3af;
      }
    `;
    
    var style = document.createElement('style');
    style.type = 'text/css';
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);
    
    // UI Construction
    var launcher = document.createElement('div');
    launcher.className = 'ps-widget-launcher';

    // Calculate Final Coordinates with Margin
    // Margin is treated as additional offset from the anchor point
    var mTop = marginTop || margin;
    var mBottom = marginBottom || margin;
    var mLeft = marginLeft || margin;
    var mRight = marginRight || margin;

    var pTop = paddingTop || padding;
    var pBottom = paddingBottom || padding;
    var pLeft = paddingLeft || padding;
    var pRight = paddingRight || padding;

    // Apply Padding to Launcher
    if (pTop) launcher.style.paddingTop = pTop + 'px';
    if (pBottom) launcher.style.paddingBottom = pBottom + 'px';
    if (pLeft) launcher.style.paddingLeft = pLeft + 'px';
    if (pRight) launcher.style.paddingRight = pRight + 'px';

    // Helper: Position logic that incorporates margin
    // We modify x/y passed to getPositionStyles based on margin
    // Default getPositionStyles(pos, x, y) uses x for left/right and y for top/bottom
    
    // Determine effective offsets
    var launcherX = offset;
    var launcherY = offset;

    // Adjust for margin based on position
    if (position.includes('left')) launcherX += mLeft;
    if (position.includes('right')) launcherX += mRight;
    if (position.includes('top')) launcherY += mTop;
    if (position.includes('bottom')) launcherY += mBottom;

    launcher.style.cssText += getPositionStyles(position, launcherX, launcherY);

    launcher.innerHTML = `
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"></circle>
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
        <line x1="12" y1="17" x2="12.01" y2="17"></line>
      </svg>
    `;
    
    var popup = document.createElement('div');
    popup.className = 'ps-widget-popup';
    
    // Calculate Popup Position
    // The popup is positioned relative to the viewport anchor, just like the launcher.
    // However, it must be shifted to sit "above" or "below" the launcher.
    // Standard gap is ~14px. Launcher height is 56px + padding.
    
    var baseLauncherHeight = 56;
    var totalLauncherHeight = baseLauncherHeight + pTop + pBottom;
    var gap = 14;

    var popupY = launcherY + totalLauncherHeight + gap; // Default for bottom-anchored
    
    // If top-anchored, the logic flips? 
    // Usually widgets are bottom-right. If top-right, popup should be BELOW launcher.
    // getPopupStyles implementation likely handles offset for bottom/top logic?
    // Let's check getPopupStyles usage: getPopupStyles(position, offset, offset + 70)
    // 70 was (56 + 14). So we just replace 70 with (totalLauncherHeight + gap).

    var popupOffset = totalLauncherHeight + gap;
    
    // Note: getPopupStyles(pos, x, y)
    // x = horizontal offset (same as launcher)
    // y = vertical offset (launcher offset + height + gap)
    
    // But wait, if position is 'top-right', y should be distance from top.
    // Launcher is at 'launcherY' from top.
    // Popup should be at 'launcherY + height + gap' from top.
    // So passing (launcherY + popupOffset) works for both top and bottom if logic is symmetric.
    
    popup.style.cssText = getPopupStyles(position, launcherX, launcherY + popupOffset);
    
    popup.innerHTML = `
      <div class="ps-widget-header">
        <div class="ps-widget-title">Hi there 👋</div>
        <div class="ps-widget-subtitle">How can we help you today?</div>
      </div>
      
      <div class="ps-widget-body">
        <!-- Search Input Simulation -->
        <div class="ps-search-box">
          <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
          <span>Ask anything...</span>
        </div>
        
        <!-- Menu Items -->
        <div class="ps-menu-item" data-action="guide">
          <div class="ps-menu-icon">
            <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>
          </div>
          <div class="ps-menu-content">
            <div class="ps-menu-title">Interactive Guide</div>
            <div class="ps-menu-desc">Start a tour of this page</div>
          </div>
          <svg width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" viewBox="0 0 24 24" style="color:#9ca3af"><path d="M9 18l6-6-6-6"/></svg>
        </div>
        
        <div class="ps-menu-item" data-action="knowledge">
          <div class="ps-menu-icon" style="background: #f0fdf4; color: #16a34a;">
            <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/></svg>
          </div>
          <div class="ps-menu-content">
            <div class="ps-menu-title">Knowledge Hub</div>
            <div class="ps-menu-desc">Browse articles and docs</div>
          </div>
          <svg width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" viewBox="0 0 24 24" style="color:#9ca3af"><path d="M9 18l6-6-6-6"/></svg>
        </div>
      </div>
      
      <div class="ps-widget-footer">
        Powered by PathSmart AI
      </div>
    `;
    
    function init() {
      document.body.appendChild(launcher);
      document.body.appendChild(popup);
      
      // Toggle
      launcher.addEventListener('click', function() {
        togglePopup();
      });
      
      // Actions
      var items = popup.querySelectorAll('.ps-menu-item');
      items.forEach(function(item) {
        item.addEventListener('click', function() {
          var action = item.getAttribute('data-action');
          if (action === 'guide') {
            // Trigger Guide Runner
            loadAndRunGuide();
          } else if (action === 'knowledge') {
            console.log('Open Knowledge Hub');
          }
        });
      });
    }
    
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      init();
    } else {
      document.addEventListener('DOMContentLoaded', init);
    }
  }

  function getPositionStyles(pos, x, y) {
    var styles = [];
    x = x + 'px';
    y = y + 'px';
    if (pos === 'bottom-left') {
        styles.push('bottom: ' + y);
        styles.push('left: ' + x);
        styles.push('right: auto');
        styles.push('top: auto');
    } else if (pos === 'top-right') {
        styles.push('top: ' + y);
        styles.push('right: ' + x);
        styles.push('bottom: auto');
        styles.push('left: auto');
    } else if (pos === 'top-left') {
        styles.push('top: ' + y);
        styles.push('left: ' + x);
        styles.push('bottom: auto');
        styles.push('right: auto');
    } else {
        styles.push('bottom: ' + y);
        styles.push('right: ' + x);
        styles.push('top: auto');
        styles.push('left: auto');
    }
    return styles.join(';');
  }

  function getPopupStyles(pos, x, y) {
      // Basic logic to position popup relative to launcher
      // This is a simplification; in reality, we might want to calculate based on launcher element
      var styles = [];
      x = x + 'px';
      y = y + 'px';
      if (pos === 'bottom-left') {
          styles.push('bottom: ' + (parseInt(y) + 70) + 'px');
          styles.push('left: ' + x);
          styles.push('transform-origin: bottom left');
      } else if (pos === 'top-right') {
          styles.push('top: ' + (parseInt(y) + 70) + 'px');
          styles.push('right: ' + x);
          styles.push('transform-origin: top right');
      } else if (pos === 'top-left') {
          styles.push('top: ' + (parseInt(y) + 70) + 'px');
          styles.push('left: ' + x);
          styles.push('transform-origin: top left');
      } else {
          // bottom-right
          styles.push('bottom: ' + (parseInt(y) + 70) + 'px'); // Move up
          styles.push('right: ' + x);
          styles.push('transform-origin: bottom right');
      }
      return styles.join(';');
  }

  function normalizeUrl(u) { return (u || '').replace(/\/$/, ''); }
  function authHeaders() { return token ? { 'Authorization': 'Bearer ' + token } : {}; }
  function getJSON(u) {
    return fetch(u, { headers: authHeaders() }).then(function (r) { return r.json(); });
  }

  function loadScript(src, callback) {
    var script = document.createElement('script');
    script.src = src;
    script.onload = callback;
    document.head.appendChild(script);
  }

  function loadAndRunGuide() {
    var popup = document.querySelector('.ps-widget-popup');
    var originalHTML = popup ? popup.innerHTML : '';
    
    function renderTourList(tours) {
        if (!popup) return;
        
        var html = '';
        
        // Header
        html += '<div style="padding: 16px 20px; border-bottom: 1px solid #f3f4f6; display: flex; justify-content: space-between; align-items: center; background: white;">';
        html += '<div style="font-weight: 600; font-size: 16px; color: #111827;">PathSmart Assistant</div>';
        html += '<div id="ps-close-guide-view" style="cursor: pointer; color: #9ca3af; padding: 4px;">';
        html += '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>';
        html += '</div>';
        html += '</div>';
        
        // Tabs
        html += '<div style="display: flex; padding: 0 20px; border-bottom: 1px solid #f3f4f6; background: white;">';
        html += '<div style="padding: 12px 4px; margin-right: 20px; border-bottom: 2px solid ' + primaryColor + '; color: ' + primaryColor + '; font-weight: 500; font-size: 14px; cursor: pointer;">Guides</div>';
        html += '<div style="padding: 12px 4px; color: #6b7280; font-size: 14px; cursor: pointer;">AI Chat</div>';
        html += '</div>';
        
        // Body (List)
        html += '<div class="ps-widget-body" style="padding: 20px; background: #f9fafb; max-height: 400px; overflow-y: auto;">';
        html += '<div style="display: flex; flex-direction: column; gap: 12px;">';
        
        tours.forEach(function(tour) {
            var tType = tour.type || '';
            html += '<div class="ps-tour-item" style="background: white; padding: 16px; border-radius: 12px; border: 1px solid #e5e7eb; display: flex; align-items: center; justify-content: space-between; box-shadow: 0 1px 2px rgba(0,0,0,0.05);">';
            
            // Text Content
            html += '<div style="flex: 1; padding-right: 12px;">';
            html += '<div style="font-weight: 600; font-size: 14px; color: #111827; margin-bottom: 4px;">' + (tour.tour_name || 'Untitled Tour') + '</div>';
            html += '<div style="font-size: 12px; color: #6b7280; line-height: 1.4;">' + (tour.tour_goal || 'No description available.') + '</div>';
            html += '</div>';
            
            // Play Button
            html += '<div class="ps-tour-play-btn" data-tour-id="' + tour.tour_id + '" data-tour-type="' + tType + '" style="cursor: pointer; color: ' + primaryColor + '; padding: 8px; border-radius: 50%; transition: background 0.2s;">';
            html += '<svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.985V5.653z"/></svg>';
            html += '</div>';
            
            html += '</div>';
        });
        
        html += '</div>'; // End List Container
        html += '</div>'; // End Body
        
        popup.innerHTML = html;
        
        // Add event listeners
        
        // Close Button (Go back to main menu or Close Widget? Screenshot has 'X', usually means close widget)
        // However, UX wise, going back to menu might be better if it was a sub-menu.
        // But user asked for this view "after clicking interactive guide".
        // Let's make 'X' close the widget, but maybe we need a back button?
        // Screenshot does NOT show back button.
        // I will make 'X' close the widget.
        var closeBtn = document.getElementById('ps-close-guide-view');
        if (closeBtn) {
            closeBtn.addEventListener('click', function() {
                togglePopup(false);
                // Optional: Restore original content after a delay so next open is fresh?
                setTimeout(function() { popup.innerHTML = originalHTML; bindMenuEvents(); }, 300);
                try { localStorage.removeItem('active-guide'); } catch(e) {}
            });
        }
        
        var playBtns = popup.querySelectorAll('.ps-tour-play-btn');
        playBtns.forEach(function(btn) {
            btn.addEventListener('click', function(e) {
                e.stopPropagation(); // Prevent bubbling if container has click
                var tid = btn.getAttribute('data-tour-id');
                var type = btn.getAttribute('data-tour-type');
                var stepsEndpoint = 'tour-steps/' + tid + '/' + (type || 'ONSCREEN-GUIDE');
                runWithEndpoint(stepsEndpoint);
            });
            btn.addEventListener('mouseenter', function() { this.style.background = '#f3f4f6'; });
            btn.addEventListener('mouseleave', function() { this.style.background = 'transparent'; });
        });
    }

    function bindMenuEvents() {
        var items = popup.querySelectorAll('.ps-menu-item');
        items.forEach(function(item) {
            item.addEventListener('click', function() {
                var action = item.getAttribute('data-action');
                if (action === 'guide') loadAndRunGuide();
                else if (action === 'knowledge') console.log('Open Knowledge Hub');
            });
        });
        // Also re-bind launcher if needed? No, launcher is outside popup.
    }

    function runWithEndpoint(ep) {
        var params = { endpoint: ep };
        if (window.PathSmartGuideRunner) {
            window.PathSmartGuideRunner.start(params); 
            togglePopup(false);
        } else {
            injectScript('pathsmart-guide-runner.js', {
              'data-guide-runner': '',
              'data-api': apiBase,
              'data-token': token,
              'data-product-id': productId,
              'data-user-id': userId
            });
            var checkInterval = setInterval(function() {
                if (window.PathSmartGuideRunner) {
                    clearInterval(checkInterval);
                    window.PathSmartGuideRunner.start(params);
                    togglePopup(false);
                }
            }, 100);
        }
    }

    // 1. If productId is available, fetch and show list (Prioritize User Selection)
    if (productId) {
         var toursUrl = normalizeUrl(apiBase) + '/tours/product_id/' + productId;
         fetch(toursUrl, { headers: authHeaders() })
             .then(function(r) { return r.json(); })
             .then(function(data) {
                 var tours = [];
                 if (data && Array.isArray(data.data)) {
                     tours = data.data;
                 } else if (Array.isArray(data)) {
                     tours = data;
                 }
                 
                 if (tours && tours.length > 0) {
                     renderTourList(tours);
                 } else {
                     console.warn('[PathSmart] No tours found for product:', productId);
                     // Fallback: If no tours found in list but we have a direct tourId, try that
                     if (tourId) {
                         var stepsEndpoint = 'tour-steps/' + tourId + '/' + tourType;
                         runWithEndpoint(stepsEndpoint);
                     } else {
                         alert('No interactive guides found for this product.');
                     }
                 }
             })
             .catch(function(err) {
                 console.error('[PathSmart] Failed to fetch tours:', err);
                 // Fallback on error
                 if (tourId) {
                     var stepsEndpoint = 'tour-steps/' + tourId + '/' + tourType;
                     runWithEndpoint(stepsEndpoint);
                 }
             });
         return;
    }

    // 2. If no productId but tourId is explicitly set, use it directly
    if (tourId) {
        var stepsEndpoint = 'tour-steps/' + tourId + '/' + tourType;
        runWithEndpoint(stepsEndpoint);
        return;
    }
        console.warn('[PathSmart] Cannot start guide: No tourId or productId configured.');
    }

  function togglePopup(forceState) {
    var launcher = document.querySelector('.ps-widget-launcher');
    var popup = document.querySelector('.ps-widget-popup');
    if (!launcher || !popup) return;
    
    var isOpen = popup.classList.contains('open');
    var newState = typeof forceState === 'boolean' ? forceState : !isOpen;
    
    if (newState) {
      popup.classList.add('open');
      launcher.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
    } else {
      popup.classList.remove('open');
      launcher.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>';
    }
  }

})();
