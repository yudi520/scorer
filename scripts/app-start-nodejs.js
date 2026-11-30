/**
 * APP 内嵌 Node.js 启动脚本（build-apk.bat 从本文件拷贝为 www/start-nodejs.js）
 * 设计要点：
 * - nodejs.start 幂等：引擎已在运行（整页刷新后再次 deviceready）时，
 *   "Engine already started" 视为启动成功，避免第二次创建房间被误报
 * - server-started 事件依赖 cordova-bridge，APK 中可能未打包；
 *   因此同时用 HTTP 轮询 /api/server-info 探测服务器就绪，不依赖 bridge
 */
window.__SCORER_EMBEDDED_RUNTIME__ = true;
window.nodejsStarting = false;
window.nodejsReady = false;
window.nodejsServerReady = false;
window.nodejsServerInfo = null;
window.nodejsLastError = null;
window.nodejsLastErrorMessage = '';
window.__scorerProbeTimer = null;

(function () {
  var EMBEDDED_HTTP_BASE = 'http://localhost:19721';

  function dispatch(name, detail) {
    try {
      document.dispatchEvent(new CustomEvent(name, { detail: detail || null }));
    } catch (e) {
      /* ignore */
    }
  }

  function requestServerInfo(onResult) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', EMBEDDED_HTTP_BASE + '/api/server-info', true);
      xhr.timeout = 2000;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) {
          return;
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            onResult(JSON.parse(xhr.responseText));
          } catch (e) {
            onResult(null);
          }
        } else {
          onResult(null);
        }
      };
      xhr.onerror = function () {
        onResult(null);
      };
      xhr.ontimeout = function () {
        onResult(null);
      };
      xhr.send();
    } catch (e) {
      onResult(null);
    }
  }

  function markServerReady(info) {
    window.nodejsServerReady = true;
    window.nodejsServerInfo = info || window.nodejsServerInfo || null;
    dispatch('nodejs-server-ready', window.nodejsServerInfo);
  }

  function probeServerReady() {
    if (window.nodejsServerReady) {
      return;
    }
    if (window.__scorerProbeTimer) {
      return;
    }
    var attempts = 0;
    var tick = function () {
      if (window.nodejsServerReady) {
        return;
      }
      attempts += 1;
      requestServerInfo(function (info) {
        if (info && info.port) {
          markServerReady(info);
          return;
        }
        if (attempts < 40) {
          window.__scorerProbeTimer = setTimeout(tick, 500);
        } else {
          window.__scorerProbeTimer = null;
        }
      });
    };
    tick();
  }

  document.addEventListener('deviceready', function () {
    window.nodejsStarting = true;
    window.nodejsServerReady = false;
    window.nodejsLastError = null;
    window.nodejsLastErrorMessage = '';

    if (typeof nodejs === 'undefined') {
      window.nodejsStarting = false;
      window.nodejsLastErrorMessage = 'nodejs-mobile-cordova plugin not found';
      dispatch('nodejs-unavailable', { message: window.nodejsLastErrorMessage });
      console.error('nodejs-mobile-cordova plugin not found');
      return;
    }

    if (nodejs.channel && typeof nodejs.channel.on === 'function') {
      nodejs.channel.on('server-started', function (msg) {
        markServerReady(msg);
        console.log('Embedded server reported ready', msg);
      });
    }

    var handleStartError = function (err) {
      var message = err && err.message ? err.message : String(err);
      // 引擎已在运行（页面刷新后重复 start）：视为成功
      if (/already started/i.test(message)) {
        window.nodejsStarting = false;
        window.nodejsReady = true;
        window.nodejsLastError = null;
        window.nodejsLastErrorMessage = '';
        dispatch('nodejs-ready');
        probeServerReady();
        return;
      }
      window.nodejsStarting = false;
      window.nodejsLastError = err;
      window.nodejsLastErrorMessage = message;
      console.error('Failed to start Node.js:', err);
      dispatch('nodejs-error', { message: message });
    };

    try {
      nodejs.start('main.js', function (err) {
        if (err) {
          handleStartError(err);
          return;
        }
        window.nodejsStarting = false;
        window.nodejsReady = true;
        window.nodejsLastError = null;
        window.nodejsLastErrorMessage = '';
        dispatch('nodejs-ready');
        console.log('Node.js server started');
        probeServerReady();
      });
    } catch (startError) {
      handleStartError(startError);
    }

    // 无论 start 结果如何，先探测一次：引擎可能已在运行
    probeServerReady();
  }, false);
})();
