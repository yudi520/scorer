const DEFAULT_SERVER_URL = "ws://localhost:19721";
const CUSTOM_SERVER_KEY = "customServerUrl";

// 断线重连：指数退避（1s 起，上限 30s），最多连续尝试 12 次后转离线
const RECONNECT_BASE_DELAY = 1000;
const RECONNECT_MAX_DELAY = 30000;
const RECONNECT_MAX_ATTEMPTS = 12;

class SocketService {
  constructor() {
    this.ws = null;
    this.listeners = new Map();
    this.reconnectTimer = null;
    this.reconnectAttempt = 0;
    this.isConnected = false;
    this.pendingMessages = [];
    this.maxPendingMessages = 100;
    this.isConnecting = false;
    this.isFlushingPending = false;
    // 记录最近一次 joinRoom 载荷，重连成功后自动恢复房间身份
    this.lastJoinPayload = null;
    this.rejoinTimer = null;

    // 自动检测服务器地址
    this.serverUrl = this.autoDetectServerUrl();
  }

  isEmbeddedRuntime() {
    if (typeof window === "undefined") {
      return false;
    }

    if (window.cordova || window.nodejs || window.__SCORER_EMBEDDED_RUNTIME__) {
      return true;
    }

    const location = window.location;
    if (!location) {
      return false;
    }

    const isLocalhostAssetLoader =
      location.protocol === "https:" &&
      (location.hostname === "localhost" || location.hostname === "127.0.0.1");

    return isLocalhostAssetLoader;
  }

  /**
   * 归一化服务器地址：允许输入 http(s)://、ws(s):// 或裸 host:port
   */
  normalizeServerUrl(url) {
    let value = String(url || "").trim();
    if (!value) {
      return null;
    }
    if (/^https:\/\//i.test(value)) {
      value = `wss://${value.slice(8)}`;
    } else if (/^http:\/\//i.test(value)) {
      value = `ws://${value.slice(7)}`;
    } else if (!/^(ws|wss):\/\//i.test(value)) {
      value = `ws://${value}`;
    }
    return value.replace(/\/+$/, "");
  }

  /**
   * 读取本地存储的自定义服务器地址（APP 连接远程服务器用）
   */
  getCustomServerUrl() {
    if (typeof uni === "undefined" || !uni.getStorageSync) {
      return null;
    }
    const stored = uni.getStorageSync(CUSTOM_SERVER_KEY);
    if (!stored || typeof stored !== "string") {
      return null;
    }
    return this.normalizeServerUrl(stored);
  }

  /**
   * 设置/清除自定义服务器地址，并立即更新连接地址
   */
  setCustomServerUrl(url) {
    if (typeof uni === "undefined" || !uni.setStorageSync) {
      return;
    }
    if (url && String(url).trim()) {
      uni.setStorageSync(CUSTOM_SERVER_KEY, String(url).trim());
      this.setServerUrl(this.normalizeServerUrl(url));
    } else {
      uni.removeStorageSync(CUSTOM_SERVER_KEY);
      this.serverUrl = this.autoDetectServerUrl();
      console.log("已清除自定义服务器地址，恢复为:", this.serverUrl);
    }
  }

  /**
   * 自动检测服务器地址
   * 优先级：自定义地址 > 页面 host（H5）> 本机默认地址（APP 内嵌）
   */
  autoDetectServerUrl() {
    const custom = this.getCustomServerUrl();
    if (custom) {
      return custom;
    }

    if (this.isEmbeddedRuntime()) {
      return DEFAULT_SERVER_URL;
    }

    // H5 模式：使用当前页面的 host
    if (
      typeof window !== "undefined" &&
      window.location &&
      window.location.host
    ) {
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      return `${protocol}//${window.location.host}`;
    }

    return DEFAULT_SERVER_URL;
  }

  /**
   * 设置服务器地址
   */
  setServerUrl(url) {
    this.serverUrl = url;
    console.log("服务器地址已设置:", url);
  }

  /**
   * 本地事件：connectionState（connected/reconnecting/offline）、reconnected
   */
  emitLocal(type, data) {
    const callbacks = this.listeners.get(type);
    if (callbacks) {
      callbacks.forEach((cb) => {
        try {
          cb(data);
        } catch (err) {
          console.error("本地事件回调执行错误:", err);
        }
      });
    }
  }

  connect(customUrl) {
    const customUrlFromStorage = this.getCustomServerUrl();
    const requestedUrl =
      customUrl || customUrlFromStorage || this.serverUrl;
    const serverUrl =
      this.isEmbeddedRuntime() && !customUrl && !customUrlFromStorage
        ? DEFAULT_SERVER_URL
        : requestedUrl;

    if (this.isConnected) {
      return Promise.resolve();
    }

    if (this.isConnecting) {
      // 并发调用共享同一个连接中的 Promise（避免预连接与自动加入竞态互相拒绝）
      return (
        this._connectingPromise ||
        Promise.reject(new Error("Connection already in progress"))
      );
    }

    this.isConnecting = true;

    const connecting = new Promise((resolve, reject) => {
      let settled = false;

      const isEmbeddedRuntime = this.isEmbeddedRuntime();
      const timeoutDuration = isEmbeddedRuntime ? 20000 : 10000;
      let retryTimer = null;

      const timeoutId = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.isConnecting = false;
          if (retryTimer) {
            clearTimeout(retryTimer);
            retryTimer = null;
          }
          reject(new Error("Connection timeout"));
        }
      }, timeoutDuration);

      const cleanupRetryTimer = () => {
        if (retryTimer) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
      };

      const scheduleRetry = (reason) => {
        if (!isEmbeddedRuntime || settled || retryTimer) {
          return false;
        }

        console.log(`WebSocket 连接未就绪，等待重试: ${reason}`);
        retryTimer = setTimeout(() => {
          retryTimer = null;
          attemptConnection();
        }, 500);
        return true;
      };

      const attemptConnection = () => {
        if (settled) {
          return;
        }

        try {
          this.ws = new WebSocket(serverUrl);

          this.ws.onopen = () => {
            if (!settled) {
              settled = true;
              cleanupRetryTimer();
              clearTimeout(timeoutId);
              console.log("WebSocket connected to:", serverUrl);
              this.isConnected = true;
              this.isConnecting = false;
              this.reconnectAttempt = 0;
              this.flushPendingMessages();
              this.emitLocal("connectionState", { state: "connected" });
              // 若有房间身份，重连后自动恢复
              if (this.lastJoinPayload) {
                if (this.rejoinTimer) {
                  clearTimeout(this.rejoinTimer);
                }
                this.rejoinTimer = setTimeout(() => {
                  this.rejoinTimer = null;
                  this.send({ type: "joinRoom", data: this.lastJoinPayload });
                }, 200);
              }
              this.emitLocal("reconnected", { serverUrl });
              resolve();
            }
          };

          this.ws.onmessage = (event) => {
            try {
              const message = JSON.parse(event.data);
              const callbacks = this.listeners.get(message.type);
              if (callbacks) {
                callbacks.forEach((cb) => cb(message.data));
              }
            } catch (err) {
              console.error("Parse message error:", err);
            }
          };

          this.ws.onerror = () => {
            if (settled) {
              return;
            }

            if (scheduleRetry("error")) {
              return;
            }

            settled = true;
            cleanupRetryTimer();
            clearTimeout(timeoutId);
            this.isConnecting = false;
            reject(new Error("WebSocket connection failed"));
          };

          this.ws.onclose = () => {
            if (!settled) {
              // 首次连接未成功
              if (scheduleRetry("close")) {
                return;
              }
              settled = true;
              cleanupRetryTimer();
              clearTimeout(timeoutId);
              this.isConnecting = false;
              reject(new Error("WebSocket connection closed"));
              return;
            }

            // 连接建立后断开：自动重连（指数退避）
            this.isConnected = false;
            this.scheduleReconnect();
          };
        } catch (err) {
          if (!settled) {
            if (scheduleRetry(`create failed: ${err.message}`)) {
              return;
            }

            settled = true;
            cleanupRetryTimer();
            clearTimeout(timeoutId);
            this.isConnecting = false;
            reject(err);
          }
        }
      };

      attemptConnection();
    });

    this._connectingPromise = connecting;
    const clearConnecting = () => {
      if (this._connectingPromise === connecting) {
        this._connectingPromise = null;
      }
    };
    connecting.then(clearConnecting, clearConnecting);
    return connecting;
  }

  scheduleReconnect() {
    if (this.reconnectTimer) {
      return;
    }

    if (this.reconnectAttempt >= RECONNECT_MAX_ATTEMPTS) {
      console.log("WebSocket 重连次数已达上限，进入离线状态");
      this.emitLocal("connectionState", {
        state: "offline",
        attempt: this.reconnectAttempt,
      });
      return;
    }

    this.reconnectAttempt += 1;
    const delay = Math.min(
      RECONNECT_BASE_DELAY * Math.pow(2, this.reconnectAttempt - 1),
      RECONNECT_MAX_DELAY,
    );
    console.log(
      `WebSocket 断开，${delay}ms 后重连（第 ${this.reconnectAttempt} 次）`,
    );
    this.emitLocal("connectionState", {
      state: "reconnecting",
      attempt: this.reconnectAttempt,
      delay,
    });

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect().catch((err) => {
        console.log("重连失败:", err.message);
        // connect 内部失败（超时/拒绝）后继续下一轮退避
        this.scheduleReconnect();
      });
    }, delay);
  }

  /**
   * 记录房间加入载荷并加入房间；断线重连成功后会自动重新加入
   */
  joinRoom(payload) {
    this.lastJoinPayload = {
      inviteCode: payload.inviteCode,
      playerName: payload.playerName,
      playerId: payload.playerId,
      memberToken: payload.memberToken,
    };
    this.send({ type: "joinRoom", data: this.lastJoinPayload });
  }

  /**
   * 离开房间后清除自动重连恢复用的身份载荷
   */
  clearJoinPayload() {
    this.lastJoinPayload = null;
    if (this.rejoinTimer) {
      clearTimeout(this.rejoinTimer);
      this.rejoinTimer = null;
    }
  }

  on(type, callback) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, []);
    }
    this.listeners.get(type).push(callback);
  }

  off(type, callback) {
    const callbacks = this.listeners.get(type);
    if (!callbacks) {
      return;
    }
    if (callback) {
      const index = callbacks.indexOf(callback);
      if (index > -1) {
        callbacks.splice(index, 1);
      }
    } else {
      // 页面卸载时调用 off(type) 不带回调：应移除该类型的全部监听，
      // 否则已销毁页面的处理器会残留并响应其他房间的广播（串台）
      this.listeners.delete(type);
    }
  }

  send(data, bypassQueue = false) {
    if (this.isConnected) {
      try {
        const messageStr = JSON.stringify(data);

        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(messageStr);
          return true;
        }
      } catch (err) {
        console.error("Send message error:", err);
        if (!bypassQueue) {
          this.enqueuePending(data);
        }
        return false;
      }
    } else {
      // 离线时入队，恢复连接后自动补发
      if (!bypassQueue) {
        this.enqueuePending(data);
      }
      return false;
    }
  }

  enqueuePending(data) {
    if (this.pendingMessages.length >= this.maxPendingMessages) {
      this.pendingMessages.shift();
      console.warn("Pending message queue full, dropped oldest message");
    }
    this.pendingMessages.push(data);
  }

  flushPendingMessages() {
    // 防止重入与无限循环
    if (this.isFlushingPending) {
      return;
    }

    const messages = this.pendingMessages.splice(0);

    if (messages.length === 0) {
      return;
    }

    this.isFlushingPending = true;

    for (const msg of messages) {
      this.send(msg, true);
    }

    this.isFlushingPending = false;
  }

  close() {
    // 完整清理：停止重连、清空状态
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.clearJoinPayload();

    if (this.ws) {
      // 置空回调，避免触发自动重连
      this.ws.onclose = null;
      this.ws.onopen = null;
      this.ws.onerror = null;
      this.ws.onmessage = null;
      try {
        this.ws.close();
      } catch (err) {
        /* ignore */
      }
      this.ws = null;
    }

    this.pendingMessages = [];
    this.reconnectAttempt = 0;
    this.isConnected = false;
    this.isConnecting = false;
    this._connectingPromise = null;
  }
}

const socketService = new SocketService();

export default socketService;
