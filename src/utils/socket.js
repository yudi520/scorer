const DEFAULT_SERVER_URL = 'ws://localhost:8080';

class SocketService {
  constructor() {
    this.ws = null;
    this.listeners = new Map();
    this.reconnectTimer = null;
    this.reconnectCount = 0;
    this.maxReconnect = 5;
    this.isConnected = false;
    this.pendingMessages = [];
    this.maxPendingMessages = 100;
    this.isConnecting = false;
    this.isFlushingPending = false; // N1: Flag to prevent re-entrancy in flushPendingMessages

    // 自动检测服务器地址
    this.serverUrl = this.autoDetectServerUrl();
  }

  /**
   * 自动检测服务器地址
   * 在 H5 模式下，使用当前页面的 host
   */
  autoDetectServerUrl() {
    // #ifdef H5
    if (typeof window !== 'undefined' && window.location) {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = window.location.host;
      return `${protocol}//${host}`;
    }
    // #endif

    return DEFAULT_SERVER_URL;
  }

  /**
   * 设置服务器地址
   */
  setServerUrl(url) {
    this.serverUrl = url;
    console.log('服务器地址已设置:', url);
  }

  connect(customUrl) {
    const serverUrl = customUrl || this.serverUrl;

    // I2: Check if already connected or connecting
    if (this.isConnected) {
      return Promise.resolve();
    }

    if (this.isConnecting) {
      return Promise.reject(new Error('Connection already in progress'));
    }

    this.isConnecting = true;

    return new Promise((resolve, reject) => {
      // N2: Add settled flag to ensure Promise is only resolved/rejected once
      let settled = false;

      // C1: Remove old event listeners before adding new ones
      uni.offSocketOpen();
      uni.offSocketMessage();
      uni.offSocketError();
      uni.offSocketClose();

      uni.connectSocket({
        url: serverUrl,
        method: 'GET'
      });

      // C2: Add connection timeout (10 seconds)
      const timeoutId = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.isConnecting = false;
          reject(new Error('Connection timeout'));
        }
      }, 10000);

      uni.onSocketOpen(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timeoutId);
          console.log('WebSocket connected to:', serverUrl);
          this.isConnected = true;
          this.isConnecting = false;
          this.reconnectCount = 0;
          this.flushPendingMessages();
          resolve();
        }
      });

      uni.onSocketMessage((res) => {
        try {
          const data = JSON.parse(res.data);
          const callbacks = this.listeners.get(data.type);
          if (callbacks) {
            callbacks.forEach(cb => cb(data));
          }
        } catch (err) {
          console.error('Parse message error:', err);
        }
      });

      uni.onSocketError((err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeoutId);
          this.isConnecting = false;
          console.error('WebSocket error:', err);
          reject(err);
        }
      });

      uni.onSocketClose(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timeoutId);
        }
        console.log('WebSocket closed');
        this.isConnected = false;
        this.isConnecting = false;
        this.autoReconnect();
      });
    });
  }

  autoReconnect() {
    if (this.reconnectCount < this.maxReconnect) {
      this.reconnectCount++;
      console.log(`Reconnecting... (${this.reconnectCount}/${this.maxReconnect})`);
      this.reconnectTimer = setTimeout(() => {
        // N3: Add error logging to autoReconnect catch block
        this.connect().catch((err) => {
          console.error('Auto-reconnect failed:', err);
        });
      }, 2000);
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
    if (callbacks) {
      const index = callbacks.indexOf(callback);
      if (index > -1) {
        callbacks.splice(index, 1);
      }
    }
  }

  send(data, bypassQueue = false) {
    if (this.isConnected) {
      // I5: Add error handling for sendSocketMessage
      try {
        uni.sendSocketMessage({
          data: JSON.stringify(data)
        });
        return true;
      } catch (err) {
        console.error('Send message error:', err);
        // N1: If send fails during flush, don't re-queue to prevent infinite loop
        if (!bypassQueue) {
          if (this.pendingMessages.length >= this.maxPendingMessages) {
            // Drop oldest message when queue is full
            this.pendingMessages.shift();
            console.warn('Pending message queue full, dropped oldest message');
          }
          this.pendingMessages.push(data);
        }
        return false;
      }
    } else {
      // I1: Limit pending messages to maxPendingMessages
      // N1: Don't queue if bypassQueue is true (called from flush)
      if (!bypassQueue) {
        if (this.pendingMessages.length >= this.maxPendingMessages) {
          // Drop oldest message when queue is full
          this.pendingMessages.shift();
          console.warn('Pending message queue full, dropped oldest message');
        }
        this.pendingMessages.push(data);
      }
      return false;
    }
  }

  flushPendingMessages() {
    // N1: Prevent re-entrancy and infinite loop
    if (this.isFlushingPending) {
      return;
    }

    // N1: Clear the queue first, then iterate to prevent infinite loop if send() fails
    const messages = this.pendingMessages.splice(0); // Creates a copy and clears the array

    if (messages.length === 0) {
      return;
    }

    this.isFlushingPending = true;

    for (const msg of messages) {
      // N1: Use bypassQueue flag to prevent re-queueing if send fails
      this.send(msg, true);
    }

    this.isFlushingPending = false;
  }

  close() {
    // I3: Complete cleanup - reset all state
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    // Clear uni-app socket listeners
    uni.offSocketOpen();
    uni.offSocketMessage();
    uni.offSocketError();
    uni.offSocketClose();

    // Clear all message listeners
    this.listeners.clear();

    // Clear pending messages
    this.pendingMessages = [];

    // Reset reconnect state
    this.reconnectCount = 0;

    // Reset connection flags
    this.isConnected = false;
    this.isConnecting = false;

    // Close the socket
    uni.closeSocket();
  }
}

const socketService = new SocketService();

export default socketService;
