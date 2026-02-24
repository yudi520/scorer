# 嵌入式服务器与网页访问实现计划

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在 Cordova APK 中内嵌 Node.js 服务器，房主用 APP，其他人用浏览器网页直接访问并同步数据

**Architecture:**
- APP 内嵌 Node.js + WebSocket 服务器 + HTTP 静态文件服务器
- 房主打开 APP 自动启动服务器，显示二维码（包含 URL）
- 其他人用浏览器扫码或输入 URL 直接进入 H5 网页版
- 所有设备通过 WebSocket 与房主 APP 实时同步

**Tech Stack:**
- cordova-plugin-nodejs (在 APK 中运行 Node.js)
- ws (WebSocket 服务器)
- express (HTTP 静态文件服务器)
- qrcode (生成二维码)
- uni-app H5 (网页版)

---

## Task 1: 安装 Cordova Node.js 插件

**Files:**
- Modify: `platforms/android/package.json`
- Modify: `platforms/android/config.xml`

**Step 1: 在 Cordova Android 项目中安装插件**

```bash
cd platforms/android
cordova plugin add cordova-plugin-nodejs
```

**Step 2: 验证插件安装**

检查 `platforms/android/config.xml` 包含：
```xml
<plugin name="cordova-plugin-nodejs" spec="~1.0.0" />
```

**Step 3: 安装 Node.js 依赖包**

```bash
cd platforms/android
npm install ws express qrcode
```

**Step 4: 提交**

```bash
git add platforms/android/package.json platforms/android/config.xml platforms/android/package-lock.json
git commit -m "feat: add cordova-plugin-nodejs and server dependencies"
```

---

## Task 2: 创建 Node.js 服务器

**Files:**
- Create: `server/embedded-server.js`

**Step 1: 创建 WebSocket + HTTP 服务器**

```javascript
/**
 * 嵌入式服务器 - 在 Cordova APK 中运行
 * 提供 WebSocket 和 HTTP 静态文件服务
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

class EmbeddedServer {
  constructor() {
    this.httpServer = null;
    this.wsServer = null;
    this.port = 8080;
    this.rooms = new Map();
  }

  /**
   * 启动服务器
   */
  start() {
    // 创建 HTTP 服务器
    this.httpServer = http.createServer((req, res) => {
      this.handleHttpRequest(req, res);
    });

    // 创建 WebSocket 服务器
    this.wsServer = new WebSocket.Server({ server: this.httpServer });

    this.wsServer.on('connection', (ws, req) => {
      this.handleWebSocketConnection(ws, req);
    });

    // 启动监听
    this.httpServer.listen(this.port, '0.0.0.0', () => {
      console.log(`服务器已启动: http://0.0.0.0:${this.port}`);
      this.getServerInfo().then(info => {
        console.log('局域网地址:', info.lanUrl);
      });
    });

    return this.getServerInfo();
  }

  /**
   * 获取服务器信息
   */
  async getServerInfo() {
    // 获取本机 IP 地址
    const os = require('os');
    const interfaces = os.networkInterfaces();
    let lanIp = 'localhost';

    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name]) {
        if (iface.family === 'IPv4' && !iface.internal) {
          lanIp = iface.address;
          break;
        }
      }
    }

    return {
      port: this.port,
      lanUrl: `http://${lanIp}:${this.port}`,
      qrCodeUrl: `http://${lanIp}:${this.port}`
    };
  }

  /**
   * 处理 HTTP 请求
   */
  handleHttpRequest(req, res) {
    // 处理 API 请求
    if (req.url.startsWith('/api/')) {
      this.handleApiRequest(req, res);
      return;
    }

    // 处理静态文件请求
    this.serveStaticFile(req, res);
  }

  /**
   * 处理 API 请求
   */
  handleApiRequest(req, res) {
    const url = req.url.substring(5); // 移除 '/api/'
    const [path, query] = url.split('?');

    res.setHeader('Content-Type', 'application/json');

    switch (path) {
      case 'server-info':
        this.getServerInfo().then(info => {
          res.writeHead(200);
          res.end(JSON.stringify(info));
        });
        break;

      case 'rooms':
        if (req.method === 'GET') {
          res.writeHead(200);
          res.end(JSON.stringify(Array.from(this.rooms.values())));
        }
        break;

      default:
        res.writeHead(404);
        res.end(JSON.stringify({ error: 'Not found' }));
    }
  }

  /**
   * 提供静态文件服务
   */
  serveStaticFile(req, res) {
    // 请求根路径返回 index.html
    let filePath = req.url === '/' ? '/index.html' : req.url;

    // 构建 H5 构建目录的路径
    const h5Path = path.join(__dirname, '../dist/build/h5');

    // 安全检查：防止路径遍历攻击
    const safePath = path.normalize(filePath).replace(/^(\.\.[\/\\])+/g, '');
    const fullPath = path.join(h5Path, safePath);

    fs.readFile(fullPath, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end('File not found');
        return;
      }

      // 设置正确的 Content-Type
      const ext = path.extname(fullPath);
      const contentTypes = {
        '.html': 'text/html',
        '.js': 'application/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.svg': 'image/svg+xml'
      };

      res.setHeader('Content-Type', contentTypes[ext] || 'application/octet-stream');
      res.writeHead(200);
      res.end(data);
    });
  }

  /**
   * 处理 WebSocket 连接
   */
  handleWebSocketConnection(ws, req) {
    console.log('新客户端连接:', req.socket.remoteAddress);

    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data);
        this.handleMessage(ws, message);
      } catch (err) {
        console.error('消息解析错误:', err);
      }
    });

    ws.on('close', () => {
      console.log('客户端断开连接');
      this.handleDisconnect(ws);
    });

    // 发送欢迎消息
    ws.send(JSON.stringify({
      type: 'connected',
      data: { message: '已连接到服务器' }
    }));
  }

  /**
   * 处理客户端消息
   */
  handleMessage(ws, message) {
    const { type, data } = message;

    switch (type) {
      case 'createRoom':
        this.createRoom(ws, data);
        break;

      case 'joinRoom':
        this.joinRoom(ws, data);
        break;

      case 'addFund':
        this.addFund(ws, data);
        break;

      case 'subtractFund':
        this.subtractFund(ws, data);
        break;

      case 'addTeaFee':
        this.addTeaFee(ws, data);
        break;

      case 'calculateSettlement':
        this.calculateSettlement(ws, data);
        break;

      default:
        console.log('未知消息类型:', type);
    }
  }

  /**
   * 创建房间
   */
  createRoom(ws, data) {
    const { name, playerName, playerCount = 2 } = data;

    const room = {
      id: this.generateId(),
      name,
      inviteCode: this.generateInviteCode(),
      playerCount,
      poolAmount: 0,
      operations: [],
      teaRecords: [],
      players: [{
        id: this.generateId(),
        name: playerName,
        isCreator: true,
        joinedAt: Date.now()
      }],
      createdAt: Date.now(),
      status: 'active'
    };

    this.rooms.set(room.id, room);

    // 广播给所有客户端
    this.broadcastToRoom(room.id, {
      type: 'roomCreated',
      data: { room }
    });

    // 发送给创建者
    ws.send(JSON.stringify({
      type: 'roomCreated',
      data: { room }
    }));

    console.log(`房间已创建: ${name} (${room.inviteCode})`);
  }

  /**
   * 加入房间
   */
  joinRoom(ws, data) {
    const { inviteCode, playerName } = data;

    const room = Array.from(this.rooms.values()).find(r => r.inviteCode === inviteCode);

    if (!room) {
      ws.send(JSON.stringify({
        type: 'error',
        data: { message: '房间不存在或邀请码错误' }
      }));
      return;
    }

    // 检查玩家是否已存在
    const existingPlayer = room.players.find(p => p.name === playerName);
    if (existingPlayer) {
      // 已存在，直接发送房间信息
      ws.send(JSON.stringify({
        type: 'roomJoined',
        data: { room }
      }));
      return;
    }

    // 添加新玩家
    const newPlayer = {
      id: this.generateId(),
      name: playerName,
      isCreator: false,
      joinedAt: Date.now()
    };

    room.players.push(newPlayer);

    // 广播给房间所有人
    this.broadcastToRoom(room.id, {
      type: 'playerJoined',
      data: { room, player: newPlayer }
    });

    // 发送给新玩家
    ws.send(JSON.stringify({
      type: 'roomJoined',
      data: { room }
    }));

    console.log(`玩家 ${playerName} 加入房间 ${room.name}`);
  }

  /**
   * 添加资金到池子
   */
  addFund(ws, data) {
    const { roomId, playerName, amount, description = '' } = data;

    const room = this.rooms.get(roomId);
    if (!room) {
      ws.send(JSON.stringify({
        type: 'error',
        data: { message: '房间不存在' }
      }));
      return;
    }

    const player = room.players.find(p => p.name === playerName);
    const playerId = player ? player.id : room.players[0].id;

    const operation = {
      id: this.generateId(),
      playerId,
      playerName,
      amount: parseFloat(amount),
      description,
      timestamp: Date.now()
    };

    room.operations.push(operation);
    room.poolAmount += operation.amount;

    // 广播给房间所有人
    this.broadcastToRoom(roomId, {
      type: 'fundAdded',
      data: { roomId, operation, poolAmount: room.poolAmount }
    });

    console.log(`资金已添加: ${amount}元, 当前池子: ${room.poolAmount}元`);
  }

  /**
   * 从池子取出资金
   */
  subtractFund(ws, data) {
    const { roomId, playerName, amount, description = '' } = data;

    const room = this.rooms.get(roomId);
    if (!room) {
      ws.send(JSON.stringify({
        type: 'error',
        data: { message: '房间不存在' }
      }));
      return;
    }

    const player = room.players.find(p => p.name === playerName);
    const playerId = player ? player.id : room.players[0].id;

    const operation = {
      id: this.generateId(),
      playerId,
      playerName,
      amount: -parseFloat(amount), // 负数表示取出
      description,
      timestamp: Date.now()
    };

    room.operations.push(operation);
    room.poolAmount += operation.amount; // 加上负数

    // 广播给房间所有人
    this.broadcastToRoom(roomId, {
      type: 'fundSubtracted',
      data: { roomId, operation, poolAmount: room.poolAmount }
    });

    console.log(`资金已取出: ${amount}元, 当前池子: ${room.poolAmount}元`);
  }

  /**
   * 添加茶水费
   */
  addTeaFee(ws, data) {
    const { roomId, playerName, amount, description = '' } = data;

    const room = this.rooms.get(roomId);
    if (!room) {
      ws.send(JSON.stringify({
        type: 'error',
        data: { message: '房间不存在' }
      }));
      return;
    }

    const teaRecord = {
      id: this.generateId(),
      playerName,
      amount: parseFloat(amount),
      description,
      timestamp: Date.now()
    };

    room.teaRecords.push(teaRecord);

    // 广播给房间所有人
    this.broadcastToRoom(roomId, {
      type: 'teaFeeAdded',
      data: { roomId, teaRecord }
    });

    console.log(`茶水费已添加: ${amount}元`);
  }

  /**
   * 计算结算
   */
  calculateSettlement(ws, data) {
    const { roomId } = data;

    const room = this.rooms.get(roomId);
    if (!room) {
      ws.send(JSON.stringify({
        type: 'error',
        data: { message: '房间不存在' }
      }));
      return;
    }

    // 茶水费总额
    const totalTeaFee = room.teaRecords.reduce((sum, r) => sum + r.amount, 0);
    const teaFeePerPlayer = totalTeaFee / room.players.length;

    // 计算结算结果
    const settlements = room.players.map(player => {
      // 该玩家的存取总额
      const playerOperations = room.operations.filter(o => o.playerId === player.id);
      const playerTotal = playerOperations.reduce((sum, o) => sum + o.amount, 0);

      return {
        playerId: player.id,
        playerName: player.name,
        operationTotal: playerTotal,
        teaFeeShare: teaFeePerPlayer,
        netAmount: playerTotal - teaFeePerPlayer
      };
    });

    const result = {
      roomId,
      settlements,
      poolAmount: room.poolAmount,
      totalTeaFee,
      teaFeePerPlayer,
      calculatedAt: Date.now()
    };

    // 广播给房间所有人
    this.broadcastToRoom(roomId, {
      type: 'settlementCalculated',
      data: result
    });

    console.log('结算已计算完成');
  }

  /**
   * 广播消息到房间所有客户端
   */
  broadcastToRoom(roomId, message) {
    const msg = JSON.stringify(message);

    this.wsServer.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    });
  }

  /**
   * 处理客户端断开
   */
  handleDisconnect(ws) {
    // 可以在这里处理断开逻辑，比如标记玩家离线
  }

  /**
   * 生成唯一ID
   */
  generateId() {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 生成6位邀请码
   */
  generateInviteCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  /**
   * 停止服务器
   */
  stop() {
    if (this.wsServer) {
      this.wsServer.close();
    }
    if (this.httpServer) {
      this.httpServer.close();
    }
    console.log('服务器已停止');
  }
}

module.exports = EmbeddedServer;
```

**Step 2: 提交**

```bash
git add server/embedded-server.js
git commit -m "feat: create embedded WebSocket + HTTP server"
```

---

## Task 3: 创建 Cordova 启动脚本

**Files:**
- Create: `platforms/android/scripts/start-server.js`
- Modify: `platforms/android/config.xml`

**Step 1: 创建启动脚本**

创建 `platforms/android/scripts/start-server.js`:

```javascript
/**
 * Cordova 启动脚本
 * 在 APP 启动时自动启动 Node.js 服务器
 */

const EmbeddedServer = require('../node/embedded-server');

// 创建并启动服务器
const server = new EmbeddedServer();

server.start().then(serverInfo => {
  console.log('服务器信息:', serverInfo);

  // 将服务器信息存储为全局变量，供 Cordova 调用
  global.embeddedServer = server;
  global.serverInfo = serverInfo;
}).catch(err => {
  console.error('服务器启动失败:', err);
});
```

**Step 2: 修改 config.xml 添加启动配置**

在 `platforms/android/config.xml` 中添加：

```xml
<platform name="android">
  <!-- 其他配置... -->

  <!-- Node.js 启动配置 -->
  <preference name="NodeServer" value="scripts/start-server.js" />
</platform>
```

**Step 3: 提交**

```bash
git add platforms/android/scripts/start-server.js platforms/android/config.xml
git commit -m "feat: add Cordova startup script for embedded server"
```

---

## Task 4: 修改 socketService 连接到本地服务器

**Files:**
- Modify: `src/utils/socket.js`

**Step 1: 修改 socketService 支持动态服务器地址**

```javascript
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
    this.isFlushingPending = false;
    this.serverUrl = DEFAULT_SERVER_URL;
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

    if (this.isConnected) {
      return Promise.resolve();
    }

    if (this.isConnecting) {
      return Promise.reject(new Error('Connection already in progress'));
    }

    this.isConnecting = true;

    return new Promise((resolve, reject) => {
      let settled = false;

      uni.offSocketOpen();
      uni.offSocketMessage();
      uni.offSocketError();
      uni.offSocketClose();

      uni.connectSocket({
        url: serverUrl,
        method: 'GET'
      });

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
            callbacks.forEach(cb => cb(data.data || data));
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

  send(data, bypassQueue = false) {
    // ... 保持现有实现不变 ...
  }

  // ... 其他方法保持不变 ...

  close() {
    // ... 保持现有实现不变 ...
  }
}

const socketService = new SocketService();

export default socketService;
```

**Step 2: 提交**

```bash
git add src/utils/socket.js
git commit -m "feat: support dynamic server URL in socketService"
```

---

## Task 5: 创建服务器信息页面

**Files:**
- Create: `src/pages/server/server.vue`
- Modify: `src/pages.json`

**Step 1: 创建服务器信息页面**

创建 `src/pages/server/server.vue`:

```vue
<template>
  <view class="page">
    <view class="container">
      <view class="header">
        <text class="title">🎮 计分器服务器</text>
        <text class="subtitle">房主专用 - 其他人扫码进入</text>
      </view>

      <view class="status-card" :class="{ connected: serverRunning }">
        <view class="status-indicator"></view>
        <text class="status-text">
          {{ serverRunning ? '服务器运行中' : '服务器未启动' }}
        </text>
      </view>

      <view class="info-section" v-if="serverInfo">
        <text class="section-title">📱 分享给其他人</text>

        <view class="qr-container">
          <canvas canvas-id="qrcode" class="qr-canvas"></canvas>
        </view>

        <view class="url-box">
          <text class="url-text">{{ serverInfo.lanUrl }}</text>
          <button class="copy-btn" @tap="copyUrl">复制</button>
        </view>

        <view class="steps">
          <text class="step-title">使用步骤：</text>
          <text class="step-item">1. 其他人用浏览器扫描上方二维码</text>
          <text class="step-item">2. 或手动输入网址：{{ serverInfo.lanUrl }}</text>
          <text class="step-item">3. 在网页上输入昵称即可加入</text>
        </view>
      </view>

      <view class="actions">
        <button class="action-btn primary" @tap="goToHome" v-if="serverRunning">
          进入应用
        </button>
        <button class="action-btn secondary" @tap="startServer" v-else>
          启动服务器
        </button>
      </view>
    </view>
  </view>
</template>

<script>
import socketService from '@/utils/socket.js';

export default {
  data() {
    return {
      serverRunning: false,
      serverInfo: null
    };
  },

  onLoad() {
    this.checkServerStatus();
  },

  methods: {
    checkServerStatus() {
      // 检查服务器状态
      uni.request({
        url: 'http://localhost:8080/api/server-info',
        success: (res) => {
          this.serverRunning = true;
          this.serverInfo = res.data;
          this.generateQRCode();
        },
        fail: () => {
          this.serverRunning = false;
        }
      });
    },

    startServer() {
      // 在 Cordova 环境中启动服务器
      if (window.cordova && window.cordova.plugins.NodeServer) {
        window.cordova.plugins.NodeServer.start(() => {
          this.serverRunning = true;
          this.getServerInfo();
        });
      } else {
        // 开发环境：提示需要服务器
        uni.showToast({
          title: '请先启动 npm run server',
          icon: 'none'
        });
      }
    },

    getServerInfo() {
      uni.request({
        url: 'http://localhost:8080/api/server-info',
        success: (res) => {
          this.serverInfo = res.data;
          this.generateQRCode();
        }
      });
    },

    generateQRCode() {
      if (!this.serverInfo) return;

      // 使用 uQRCode 生成二维码
      const QRCode = require('@dcloudio/qrcode');
      QRCode.draw(this.serverInfo.lanUrl, 'qrcode', {
        size: 200
      });
    },

    copyUrl() {
      uni.setClipboardData({
        data: this.serverInfo.lanUrl,
        success: () => {
          uni.showToast({ title: '已复制', icon: 'success' });
        }
      });
    },

    goToHome() {
      uni.reLaunch({ url: '/pages/index/index' });
    }
  }
};
</script>

<style scoped>
.page {
  min-height: 100vh;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.container {
  padding: 40rpx;
}

.header {
  text-align: center;
  margin-bottom: 40rpx;
}

.title {
  display: block;
  font-size: 48rpx;
  font-weight: bold;
  color: #fff;
  margin-bottom: 10rpx;
}

.subtitle {
  display: block;
  font-size: 26rpx;
  color: rgba(255, 255, 255, 0.8);
}

.status-card {
  background: #fff;
  border-radius: 20rpx;
  padding: 30rpx;
  margin-bottom: 30rpx;
  display: flex;
  align-items: center;
  gap: 20rpx;
}

.status-indicator {
  width: 20rpx;
  height: 20rpx;
  border-radius: 50%;
  background: #ff4d4f;
}

.status-card.connected .status-indicator {
  background: #52c41a;
}

.status-text {
  font-size: 28rpx;
  font-weight: bold;
  color: #333;
}

.info-section {
  background: #fff;
  border-radius: 20rpx;
  padding: 40rpx;
  margin-bottom: 30rpx;
}

.section-title {
  display: block;
  font-size: 32rpx;
  font-weight: bold;
  color: #333;
  margin-bottom: 30rpx;
  text-align: center;
}

.qr-container {
  display: flex;
  justify-content: center;
  margin-bottom: 30rpx;
}

.qr-canvas {
  width: 400rpx;
  height: 400rpx;
}

.url-box {
  display: flex;
  align-items: center;
  gap: 15rpx;
  background: #f5f5f5;
  border-radius: 10rpx;
  padding: 15rpx 20rpx;
  margin-bottom: 30rpx;
}

.url-text {
  flex: 1;
  font-size: 24rpx;
  color: #666;
  word-break: break-all;
}

.copy-btn {
  padding: 10rpx 25rpx;
  background: #667eea;
  color: #fff;
  border-radius: 8rpx;
  font-size: 24rpx;
  border: none;
}

.steps {
  background: #f8f9ff;
  border-radius: 15rpx;
  padding: 25rpx;
}

.step-title {
  display: block;
  font-size: 26rpx;
  font-weight: bold;
  color: #333;
  margin-bottom: 15rpx;
}

.step-item {
  display: block;
  font-size: 24rpx;
  color: #666;
  line-height: 40rpx;
  margin-bottom: 8rpx;
}

.actions {
  display: flex;
  gap: 20rpx;
}

.action-btn {
  flex: 1;
  height: 90rpx;
  border-radius: 45rpx;
  font-size: 30rpx;
  font-weight: bold;
  border: none;
}

.action-btn.primary {
  background: #fff;
  color: #667eea;
}

.action-btn.secondary {
  background: #fff;
  color: #667eea;
}
</style>
```

**Step 2: 在 pages.json 中注册页面**

修改 `src/pages.json`，添加：

```json
{
  "pages": [
    // ... 其他页面 ...
    {
      "path": "pages/server/server",
      "style": {
        "navigationBarTitleText": "服务器"
      }
    }
  ]
}
```

**Step 3: 提交**

```bash
git add src/pages/server/server.vue src/pages.json
git commit -m "feat: add server info page with QR code"
```

---

## Task 6: 修改 index.vue 添加服务器配置入口

**Files:**
- Modify: `src/pages/index/index.vue`

**Step 1: 在首页添加服务器配置按钮**

在 `src/pages/index/index.vue` 的快速操作区域添加：

```vue
<!-- 快速操作 -->
<view class="quick-actions">
  <button class="action-btn primary" @tap="createRoom">
    <!-- 现有内容 -->
  </button>
  <button class="action-btn secondary" @tap="showJoinDialog">
    <!-- 现有内容 -->
  </button>
</view>

<!-- 新增：服务器配置按钮（仅 APP 内显示） -->
<view class="server-config" v-if="isApp">
  <button class="server-btn" @tap="goToServer">
    <text class="server-icon">🖥️</text>
    <text class="server-text">服务器设置</text>
  </button>
</view>
```

在 script 中添加：

```javascript
data() {
  return {
    // ... 现有数据 ...
    isApp: false
  };
},

onLoad() {
  this.setupListeners();
  this.checkPlatform();
},

methods: {
  // ... 现有方法 ...

  checkPlatform() {
    // #ifdef APP-PLUS
    this.isApp = true;
    // #endif
  },

  goToServer() {
    uni.navigateTo({ url: '/pages/server/server' });
  }
}
```

在 style 中添加：

```css
.server-config {
  margin-bottom: 20rpx;
}

.server-btn {
  width: 100%;
  background: rgba(255, 255, 255, 0.2);
  border-radius: 20rpx;
  padding: 20rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 15rpx;
  border: 2rpx solid rgba(255, 255, 255, 0.3);
}

.server-icon {
  font-size: 32rpx;
}

.server-text {
  font-size: 26rpx;
  color: #fff;
  font-weight: 500;
}
```

**Step 2: 提交**

```bash
git add src/pages/index/index.vue
git commit -m "feat: add server config entry in home page"
```

---

## Task 7: 修改 room.vue 显示共享资金池

**Files:**
- Modify: `src/pages/room/room.vue`

**Step 1: 更新资金池显示**

修改资金标签页，显示共享池子而不是个人资金：

```vue
<view class="pool-display">
  <text class="pool-label">资金池总额</text>
  <text class="pool-amount">¥{{ poolAmount.toFixed(2) }}</text>
</view>

<view class="operation-list">
  <view class="operation-item" v-for="(op, index) in operations" :key="op.id">
    <view class="op-header">
      <text class="op-player">{{ op.playerName }}</text>
      <text class="op-time">{{ formatTime(op.timestamp) }}</text>
    </view>
    <view class="op-content">
      <text class="op-desc">{{ op.description || '无描述' }}</text>
      <text class="op-amount" :class="op.amount >= 0 ? 'positive' : 'negative'">
        {{ op.amount >= 0 ? '+' : '' }}{{ op.amount.toFixed(2) }}
      </text>
    </view>
  </view>
</view>
```

在 script 中添加：

```javascript
data() {
  return {
    // ... 现有数据 ...
    poolAmount: 0,
    operations: []
  };
},

methods: {
  loadRoomData() {
    const room = this.room;
    this.poolAmount = room.poolAmount || 0;
    this.operations = (room.operations || []).slice().reverse();
  },

  handleFundAdded(data) {
    this.poolAmount = data.poolAmount;
    this.operations.unshift(data.operation);
  },

  handleFundSubtracted(data) {
    this.poolAmount = data.poolAmount;
    this.operations.unshift(data.operation);
  }
}
```

**Step 2: 提交**

```bash
git add src/pages/room/room.vue
git commit -m "feat: update room page to display shared pool"
```

---

## Task 8: 修改 fund.vue 使用共享池逻辑

**Files:**
- Modify: `src/pages/fund/fund.vue`

**Step 1: 更新资金操作逻辑**

修改添加/减少资金的逻辑，操作共享池：

```javascript
methods: {
  addFund() {
    const amount = this.fundAmount;
    if (!amount || amount <= 0) {
      uni.showToast({ title: '请输入有效金额', icon: 'none' });
      return;
    }

    socketService.send({
      type: 'addFund',
      data: {
        roomId: this.room.id,
        playerName: this.playerName,
        amount: amount,
        description: this.fundDescription
      }
    });

    this.clearForm();
    uni.showToast({ title: '已存入资金池', icon: 'success' });
  },

  subtractFund() {
    const amount = this.fundAmount;
    if (!amount || amount <= 0) {
      uni.showToast({ title: '请输入有效金额', icon: 'none' });
      return;
    }

    socketService.send({
      type: 'subtractFund',
      data: {
        roomId: this.room.id,
        playerName: this.playerName,
        amount: amount,
        description: this.fundDescription
      }
    });

    this.clearForm();
    uni.showToast({ title: '已从资金池取出', icon: 'success' });
  }
}
```

**Step 2: 提交**

```bash
git add src/pages/fund/fund.vue
git commit -m "feat: update fund page to use shared pool logic"
```

---

## Task 9: 更新 build 脚本

**Files:**
- Modify: `package.json`
- Modify: `scripts/copy-to-cordova.js`

**Step 1: 添加服务器启动脚本**

在 `package.json` 中添加：

```json
{
  "scripts": {
    // ... 现有脚本 ...
    "server": "node server/embedded-server.js",
    "dev:all": "concurrently \"npm run dev:h5\" \"npm run server\""
  }
}
```

**Step 2: 更新 Cordova 复制脚本**

修改 `scripts/copy-to-cordova.js`，确保复制 H5 构建和服务器文件：

```javascript
const fs = require('fs');
const path = require('path');

const h5BuildPath = path.join(__dirname, '../dist/build/h5');
const cordovaWWWPath = path.join(__dirname, '../platforms/android/www');
const serverDestPath = path.join(__dirname, '../platforms/android/node');

// 复制 H5 构建到 Cordova www
function copyRecursiveSync(src, dest) {
  const exists = fs.existsSync(src);
  const stats = exists && fs.statSync(src);
  const isDirectory = exists && stats.isDirectory();

  if (isDirectory) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    fs.readdirSync(src).forEach(child => {
      copyRecursiveSync(path.join(src, child), path.join(dest, child));
    });
  } else {
    fs.copyFileSync(src, dest);
  }
}

// 清空并复制 www
if (fs.existsSync(cordovaWWWPath)) {
  fs.readdirSync(cordovaWWWPath).forEach(file => {
    const filePath = path.join(cordovaWWWPath, file);
    const stat = fs.statSync(filePath);
    if (stat.isFile()) {
      fs.unlinkSync(filePath);
    }
  });
}

copyRecursiveSync(h5BuildPath, cordovaWWWPath);

// 复制服务器文件
if (!fs.existsSync(serverDestPath)) {
  fs.mkdirSync(serverDestPath, { recursive: true });
}

fs.copyFileSync(
  path.join(__dirname, '../server/embedded-server.js'),
  path.join(serverDestPath, 'embedded-server.js')
);

console.log('H5 build and server files copied to Cordova successfully!');
```

**Step 3: 提交**

```bash
git add package.json scripts/copy-to-cordova.js
git commit -m "feat: update build scripts for embedded server"
```

---

## Task 10: 更新 README 文档

**Files:**
- Modify: `README.md`

**Step 1: 更新使用说明**

```markdown
# 计分器 - 多设备实时同步

## 功能特性

- **多设备同步**: 房主用 APP，其他人用浏览器直接访问
- **共享资金池**: 所有人共同操作一个资金池，可以存取任意金额
- **实时更新**: 所有操作实时同步到所有设备
- **二维码分享**: 一键生成二维码，其他人扫码即玩

## 使用场景

### 场景 1：房主用 APP，其他人用浏览器

1. **房主操作**
   - 打开 APP，进入"服务器设置"
   - 服务器自动启动，显示二维码
   - 分享二维码或网址给其他人

2. **其他人操作**
   - 用浏览器扫描二维码
   - 或手动输入网址（如 http://192.168.1.100:8080）
   - 在网页上输入昵称即可加入

### 场景 2：所有人用 APP

- 所有人下载 APP
- 房主创建房间后分享邀请码
- 其他人输入邀请码加入

## 开发调试

### 启动开发环境

```bash
# 终端 1: 启动 H5 开发服务器
npm run dev:h5

# 终端 2: 启动嵌入式服务器（模拟）
npm run server

# 或同时启动两者
npm run dev:all
```

### 构建 APK

```bash
# 1. 构建 H5
npm run build:h5

# 2. 复制到 Cordova
npm run copy:cordova

# 3. 构建 APK
cd platforms/android
cordova build android
```

## 技术架构

- **前端**: uni-app + Vue 3
- **后端**: Node.js + WebSocket + Express（嵌入在 APK 中）
- **打包**: Cordova Android
- **通信**: WebSocket 实时双向通信

## 数据结构

### 共享资金池

```javascript
Room {
  id, name, inviteCode,
  poolAmount: 0,        // 资金池总额（可以为负）
  operations: [],       // 所有存取操作记录
  teaRecords: [],       // 茶水费记录（独立）
  players: []
}

Operation {
  playerId, playerName,
  amount,               // 正数=存入，负数=取出
  description,
  timestamp
}
```

## 局域网使用说明

1. 确保所有设备在同一 WiFi 网络
2. 房主打开 APP，服务器自动启动
3. 防火墙可能需要允许 8080 端口
4. 如果无法连接，检查房主设备的 IP 地址
```

**Step 2: 提交**

```bash
git add README.md
git commit -m "docs: update README for multi-device sync feature"
```

---

## 测试验证

### 本地测试

1. 启动服务器: `npm run server`
2. 启动 H5: `npm run dev:h5`
3. 浏览器打开: `http://localhost:8080`
4. 多个浏览器窗口模拟多用户

### 真机测试

1. 构建 APK 并安装到手机
2. 手机连接 WiFi
3. 打开 APP，查看服务器地址
4. 其他设备浏览器访问该地址

---

## 完成检查清单

- [ ] Cordova Node.js 插件安装成功
- [ ] 嵌入式服务器可以启动
- [ ] HTTP 静态文件服务正常
- [ ] WebSocket 连接和消息处理正常
- [ ] H5 页面可以通过浏览器访问
- [ ] 二维码生成和显示正常
- [ ] 资金池操作实时同步
- [ ] 茶水费独立计算正常
- [ ] 结算功能正常
- [ ] APK 构建成功
- [ ] 文档更新完整
