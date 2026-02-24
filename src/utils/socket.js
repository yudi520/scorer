const SERVER_URL = 'ws://localhost:8080';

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
  }

  connect() {
    // I2: Check if already connected or connecting
    if (this.isConnected) {
      return Promise.resolve();
    }

    if (this.isConnecting) {
      return Promise.reject(new Error('Connection already in progress'));
    }

    this.isConnecting = true;

    return new Promise((resolve, reject) => {
      // C1: Remove old event listeners before adding new ones
      uni.offSocketOpen();
      uni.offSocketMessage();
      uni.offSocketError();
      uni.offSocketClose();

      uni.connectSocket({
        url: SERVER_URL,
        method: 'GET'
      });

      // C2: Add connection timeout (10 seconds)
      const timeoutId = setTimeout(() => {
        this.isConnecting = false;
        reject(new Error('Connection timeout'));
      }, 10000);

      uni.onSocketOpen(() => {
        clearTimeout(timeoutId);
        console.log('WebSocket connected');
        this.isConnected = true;
        this.isConnecting = false;
        this.reconnectCount = 0;
        this.flushPendingMessages();
        resolve();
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
        clearTimeout(timeoutId);
        this.isConnecting = false;
        console.error('WebSocket error:', err);
        reject(err);
      });

      uni.onSocketClose(() => {
        clearTimeout(timeoutId);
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
        this.connect().catch(() => {});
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

  send(data) {
    if (this.isConnected) {
      // I5: Add error handling for sendSocketMessage
      try {
        uni.sendSocketMessage({
          data: JSON.stringify(data)
        });
        return true;
      } catch (err) {
        console.error('Send message error:', err);
        return false;
      }
    } else {
      // I1: Limit pending messages to maxPendingMessages
      if (this.pendingMessages.length >= this.maxPendingMessages) {
        // Drop oldest message when queue is full
        this.pendingMessages.shift();
        console.warn('Pending message queue full, dropped oldest message');
      }
      this.pendingMessages.push(data);
      return false;
    }
  }

  flushPendingMessages() {
    while (this.pendingMessages.length > 0) {
      const msg = this.pendingMessages.shift();
      this.send(msg);
    }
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
