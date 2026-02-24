# 小程序转 H5 + Cordova APK 实现计划

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**目标：** 将微信小程序计分器应用改造为 uni-app H5 应用，并通过 Cordova 打包成 Android APK

**架构：** 使用 uni-app 框架迁移小程序代码，通过条件编译处理平台差异，将 H5 构建产物集成到 Cordova Android 项目中打包成 APK

**技术栈：** uni-app, Vue.js, Cordova Android, WebSocket

---

## Task 1: 创建 uni-app 项目结构

**Files:**
- Create: `src/pages.json`
- Create: `src/manifest.json`
- Create: `src/main.js`
- Create: `src/App.vue`
- Create: `package.json`

**Step 1: 创建项目根目录和 package.json**

```bash
cd "E:\others\Mini-Program\Scorer"
mkdir -p src/pages src/components src/utils src/static
```

创建 `package.json`:
```json
{
  "name": "scorer-h5",
  "version": "1.0.0",
  "description": "计分器 H5 应用",
  "main": "main.js",
  "scripts": {
    "build:h5": "uni build --platform h5",
    "dev:h5": "uni --platform h5"
  },
  "dependencies": {
    "@dcloudio/uni-app": "^3.0.0",
    "@dcloudio/uni-h5": "^3.0.0",
    "vue": "^3.0.0"
  },
  "devDependencies": {
    "@dcloudio/vite-plugin-uni": "^3.0.0",
    "vite": "^4.0.0"
  }
}
```

**Step 2: 创建 pages.json 配置文件**

创建 `src/pages.json`:
```json
{
  "pages": [
    {
      "path": "pages/index/index",
      "style": {
        "navigationBarTitleText": "计分器",
        "navigationBarBackgroundColor": "#1890ff",
        "navigationBarTextStyle": "white"
      }
    },
    {
      "path": "pages/room/create/create",
      "style": {
        "navigationBarTitleText": "创建房间",
        "navigationBarBackgroundColor": "#1890ff",
        "navigationBarTextStyle": "white"
      }
    },
    {
      "path": "pages/room/room",
      "style": {
        "navigationBarTitleText": "房间",
        "navigationBarBackgroundColor": "#1890ff",
        "navigationBarTextStyle": "white"
      }
    },
    {
      "path": "pages/fund/fund",
      "style": {
        "navigationBarTitleText": "资金管理",
        "navigationBarBackgroundColor": "#1890ff",
        "navigationBarTextStyle": "white"
      }
    },
    {
      "path": "pages/tea/tea",
      "style": {
        "navigationBarTitleText": "茶水费用",
        "navigationBarBackgroundColor": "#1890ff",
        "navigationBarTextStyle": "white"
      }
    },
    {
      "path": "pages/settle/settle",
      "style": {
        "navigationBarTitleText": "结算",
        "navigationBarBackgroundColor": "#1890ff",
        "navigationBarTextStyle": "white"
      }
    }
  ],
  "globalStyle": {
    "backgroundTextStyle": "light",
    "navigationBarBackgroundColor": "#1890ff",
    "navigationBarTitleText": "计分器",
    "navigationBarTextStyle": "white"
  }
}
```

**Step 3: 创建 manifest.json 配置文件**

创建 `src/manifest.json`:
```json
{
  "name": "计分器",
  "appid": "",
  "description": "房间账目管理应用",
  "versionName": "1.0.0",
  "versionCode": "100",
  "transformPx": false,
  "app-plus": {
    "usingComponents": true,
    "nvueStyleCompiler": "uni-app",
    "compilerVersion": 3,
    "splashscreen": {
      "alwaysShowBeforeRender": true,
      "waiting": true,
      "autoclose": true,
      "delay": 0
    },
    "modules": {},
    "distribute": {
      "android": {
        "permissions": [
          "<uses-permission android:name=\"android.permission.INTERNET\"/>",
          "<uses-permission android:name=\"android.permission.ACCESS_NETWORK_STATE\"/>"
        ]
      }
    }
  },
  "h5": {
    "router": {
      "mode": "hash",
      "base": "./"
    },
    "optimization": {
      "treeShaking": {
        "enable": true
      }
    },
    "devServer": {
      "port": 8081,
      "disableHostCheck": true
    }
  }
}
```

**Step 4: 创建 main.js 入口文件**

创建 `src/main.js`:
```javascript
import App from './App.vue'
import { createSSRApp } from 'vue'

export function createApp() {
  const app = createSSRApp(App)
  return {
    app
  }
}
```

**Step 5: 创建 App.vue 根组件**

创建 `src/App.vue`:
```vue
<script>
export default {
  onLaunch() {
    this.globalData = {
      userInfo: null,
      currentRoom: null
    }
  }
}
</script>

<style>
/*每个页面公共css */
@import './static/common.css';
</style>
```

**Step 6: 初始化项目**

```bash
npm install
```

**Step 7: 提交**

```bash
git add .
git commit -m "feat: create uni-app project structure"
```

---

## Task 2: 迁移 socketService 工具类

**Files:**
- Create: `src/utils/socket.js`

**Step 1: 创建适配 uni-app 的 socketService**

创建 `src/utils/socket.js`:
```javascript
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
  }

  connect() {
    return new Promise((resolve, reject) => {
      uni.connectSocket({
        url: SERVER_URL,
        method: 'GET'
      });

      uni.onSocketOpen(() => {
        console.log('WebSocket connected');
        this.isConnected = true;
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
        console.error('WebSocket error:', err);
        reject(err);
      });

      uni.onSocketClose(() => {
        console.log('WebSocket closed');
        this.isConnected = false;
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
      uni.sendSocketMessage({
        data: JSON.stringify(data)
      });
      return true;
    } else {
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
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    uni.closeSocket();
  }
}

const socketService = new SocketService();

export default socketService;
```

**Step 2: 提交**

```bash
git add src/utils/socket.js
git commit -m "feat: migrate socketService to uni-app"
```

---

## Task 3: 迁移首页 (index)

**Files:**
- Create: `src/pages/index/index.vue`
- Create: `src/pages/index/index.css`

**Step 1: 读取原始小程序文件**

读取原始文件作为参考:
```bash
# 原文件在: E:\others\Mini-Program\Scorer\pages\index\index.js
#           E:\others\Mini-Program\Scorer\pages\index\index.wxml
#           E:\others\Mini-Program\Scorer\pages\index\index.wxss
```

**Step 2: 创建 index.vue 页面**

创建 `src/pages/index/index.vue`:
```vue
<template>
  <view class="container">
    <view v-if="!isConnected" class="connection-status">
      <text class="status-text">正在连接服务器...</text>
    </view>

    <view class="header">
      <text class="title">计分器</text>
      <text class="subtitle">轻松管理房间账目</text>
    </view>

    <view class="action-section">
      <button class="btn-primary" @tap="createRoom">创建房间</button>
      <button class="btn-secondary" @tap="showJoinDialog">加入房间</button>
    </view>

    <view v-if="recentRooms.length > 0" class="recent-section">
      <text class="section-title">最近加入的房间</text>
      <view class="room-list">
        <view
          class="room-item"
          v-for="room in recentRooms"
          :key="room.code"
          @tap="joinRoomById"
          :data-room="room"
        >
          <view class="room-info">
            <text class="room-name">{{ room.name }}</text>
            <text class="room-code">邀请码: {{ room.code }}</text>
          </view>
        </view>
      </view>
    </view>

    <view class="tips-section">
      <text class="tips-title">使用说明</text>
      <text class="tips-item">1. 点击"创建房间"创建新房间</text>
      <text class="tips-item">2. 将邀请码分享给朋友</text>
      <text class="tips-item">3. 朋友输入邀请码加入房间</text>
      <text class="tips-item">4. 房间内可以管理资金和茶水费用</text>
    </view>

    <view v-if="showModal" class="modal">
      <view class="modal-mask" @tap="hideModal"></view>
      <view class="modal-content">
        <text class="modal-title">加入房间</text>
        <input
          class="input-field"
          placeholder="请输入6位邀请码"
          maxlength="6"
          @input="onCodeInput"
          :value="joinCode"
        />
        <view class="modal-actions">
          <button class="btn-cancel" @tap="hideModal">取消</button>
          <button class="btn-confirm" @tap="confirmJoin">确定</button>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
import socketService from '@/utils/socket.js'

function generateOpenid() {
  return 'user_' + Math.random().toString(36).substring(2, 15);
}

function formatTime(isoString) {
  const date = new Date(isoString);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${month}-${day} ${hour}:${minute}`;
}

export default {
  data() {
    return {
      showModal: false,
      joinCode: '',
      recentRooms: [],
      isConnecting: false,
      isConnected: false
    }
  },

  onLoad() {
    this.initSocket();
  },

  async initSocket() {
    if (this.isConnecting) return;

    this.setData({ isConnecting: true });

    let userInfo = uni.getStorageSync('userInfo');
    if (!userInfo) {
      userInfo = {
        openid: generateOpenid(),
        nickname: '玩家' + Math.floor(Math.random() * 1000)
      };
      uni.setStorageSync('userInfo', userInfo);
    }

    try {
      await socketService.connect();
      this.setData({ isConnected: true });
      this.loadRecentRooms();
      this.setupListeners();
    } catch (err) {
      uni.showToast({ title: '连接服务器失败', icon: 'none' });
    } finally {
      this.setData({ isConnecting: false });
    }
  },

  setupListeners() {
    socketService.on('roomJoined', (data) => {
      uni.setStorageSync('currentRoom', data.room);
      this.saveRecentRoom(data.room);
      uni.navigateTo({ url: '/pages/room/room' });
    });

    socketService.on('roomCreated', (data) => {
      uni.setStorageSync('currentRoom', data.room);
      this.saveRecentRoom(data.room);
      uni.navigateTo({ url: '/pages/room/room' });
    });

    socketService.on('error', (data) => {
      uni.showToast({ title: data.message, icon: 'none' });
    });
  },

  methods: {
    loadRecentRooms() {
      const recentRooms = uni.getStorageSync('recentRooms') || [];
      this.setData({ recentRooms });
    },

    saveRecentRoom(room) {
      let recentRooms = uni.getStorageSync('recentRooms') || [];
      recentRooms = recentRooms.filter(r => r.code !== room.code);
      recentRooms.unshift(room);
      if (recentRooms.length > 5) {
        recentRooms = recentRooms.slice(0, 5);
      }
      uni.setStorageSync('recentRooms', recentRooms);
      this.setData({ recentRooms });
    },

    onShow() {
      this.loadRecentRooms();
    },

    createRoom() {
      uni.navigateTo({
        url: '/pages/room/create/create'
      });
    },

    showJoinDialog() {
      this.setData({ showModal: true, joinCode: '' });
    },

    hideModal() {
      this.setData({ showModal: false, joinCode: '' });
    },

    onCodeInput(e) {
      this.setData({ joinCode: e.detail.value.toUpperCase() });
    },

    confirmJoin() {
      const code = this.joinCode;
      if (!code || code.length !== 6) {
        uni.showToast({ title: '请输入6位邀请码', icon: 'none' });
        return;
      }

      const userInfo = uni.getStorageSync('userInfo');

      socketService.send({
        type: 'joinRoom',
        code: code,
        openid: userInfo.openid,
        nickname: userInfo.nickname,
        avatar: ''
      });
    },

    joinRoomById(e) {
      const room = e.currentTarget.dataset.room;
      uni.setStorageSync('currentRoom', room);
      uni.navigateTo({ url: '/pages/room/room' });
    }
  },

  onUnload() {
    socketService.off('roomJoined');
    socketService.off('roomCreated');
    socketService.off('error');
  }
}
</script>

<style scoped>
.container {
  min-height: 100vh;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: 40rpx 30rpx;
}

.connection-status {
  background: rgba(255, 255, 255, 0.2);
  padding: 20rpx;
  border-radius: 10rpx;
  text-align: center;
  margin-bottom: 40rpx;
}

.status-text {
  color: #fff;
  font-size: 28rpx;
}

.header {
  text-align: center;
  margin-bottom: 80rpx;
}

.title {
  display: block;
  font-size: 60rpx;
  font-weight: bold;
  color: #fff;
  margin-bottom: 20rpx;
}

.subtitle {
  display: block;
  font-size: 28rpx;
  color: rgba(255, 255, 255, 0.8);
}

.action-section {
  display: flex;
  flex-direction: column;
  gap: 30rpx;
  margin-bottom: 60rpx;
}

.btn-primary, .btn-secondary {
  height: 90rpx;
  border-radius: 45rpx;
  font-size: 32rpx;
  font-weight: bold;
  border: none;
}

.btn-primary {
  background: #fff;
  color: #667eea;
}

.btn-secondary {
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
  border: 2rpx solid #fff;
}

.recent-section {
  background: rgba(255, 255, 255, 0.95);
  border-radius: 20rpx;
  padding: 30rpx;
  margin-bottom: 40rpx;
}

.section-title {
  display: block;
  font-size: 32rpx;
  font-weight: bold;
  color: #333;
  margin-bottom: 20rpx;
}

.room-list {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}

.room-item {
  background: #f5f5f5;
  border-radius: 10rpx;
  padding: 25rpx;
}

.room-info {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.room-name {
  font-size: 30rpx;
  font-weight: bold;
  color: #333;
}

.room-code {
  font-size: 24rpx;
  color: #999;
}

.tips-section {
  background: rgba(255, 255, 255, 0.95);
  border-radius: 20rpx;
  padding: 30rpx;
}

.tips-title {
  display: block;
  font-size: 32rpx;
  font-weight: bold;
  color: #333;
  margin-bottom: 20rpx;
}

.tips-item {
  display: block;
  font-size: 26rpx;
  color: #666;
  line-height: 40rpx;
  margin-bottom: 10rpx;
}

.modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 999;
}

.modal-mask {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
}

.modal-content {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 80%;
  max-width: 500rpx;
  background: #fff;
  border-radius: 20rpx;
  padding: 40rpx;
}

.modal-title {
  display: block;
  font-size: 36rpx;
  font-weight: bold;
  color: #333;
  text-align: center;
  margin-bottom: 40rpx;
}

.input-field {
  width: 100%;
  height: 80rpx;
  border: 2rpx solid #ddd;
  border-radius: 10rpx;
  padding: 0 20rpx;
  font-size: 28rpx;
  margin-bottom: 40rpx;
  box-sizing: border-box;
}

.modal-actions {
  display: flex;
  gap: 20rpx;
}

.btn-cancel, .btn-confirm {
  flex: 1;
  height: 80rpx;
  border-radius: 40rpx;
  font-size: 28rpx;
  border: none;
}

.btn-cancel {
  background: #f5f5f5;
  color: #666;
}

.btn-confirm {
  background: #667eea;
  color: #fff;
}
</style>
```

**Step 3: 提交**

```bash
git add src/pages/index/
git commit -m "feat: migrate index page to uni-app"
```

---

## Task 4: 迁移创建房间页面 (room/create)

**Files:**
- Create: `src/pages/room/create/create.vue`

**Step 1: 读取原始小程序文件**

```bash
# 原文件在: E:\others\Mini-Program\Scorer\pages\room\create\create.js
#           E:\others\Mini-Program\Scorer\pages\room\create\create.wxml
#           E:\others\Mini-Program\Scorer\pages\room\create\create.wxss
```

**Step 2: 创建 create.vue 页面**

创建 `src/pages/room/create/create.vue`:
```vue
<template>
  <view class="container">
    <view class="form-section">
      <view class="form-item">
        <text class="label">房间名称</text>
        <input
          class="input"
          placeholder="请输入房间名称"
          :value="roomName"
          @input="onRoomNameInput"
          maxlength="20"
        />
      </view>

      <view class="form-item">
        <text class="label">初始资金</text>
        <input
          class="input"
          type="number"
          placeholder="请输入初始资金"
          :value="initialFund"
          @input="onInitialFundInput"
        />
      </view>

      <view class="form-item">
        <text class="label">玩家人数</text>
        <input
          class="input"
          type="number"
          placeholder="请输入玩家人数"
          :value="playerCount"
          @input="onPlayerCountInput"
        />
      </view>
    </view>

    <button class="btn-create" @tap="createRoom">创建房间</button>
  </view>
</template>

<script>
import socketService from '@/utils/socket.js'

export default {
  data() {
    return {
      roomName: '',
      initialFund: '',
      playerCount: ''
    }
  },

  methods: {
    onRoomNameInput(e) {
      this.setData({ roomName: e.detail.value });
    },

    onInitialFundInput(e) {
      this.setData({ initialFund: e.detail.value });
    },

    onPlayerCountInput(e) {
      this.setData({ playerCount: e.detail.value });
    },

    createRoom() {
      const { roomName, initialFund, playerCount } = this;

      if (!roomName) {
        uni.showToast({ title: '请输入房间名称', icon: 'none' });
        return;
      }

      if (!initialFund || isNaN(initialFund)) {
        uni.showToast({ title: '请输入有效的初始资金', icon: 'none' });
        return;
      }

      if (!playerCount || isNaN(playerCount) || playerCount < 2) {
        uni.showToast({ title: '玩家人数至少2人', icon: 'none' });
        return;
      }

      const userInfo = uni.getStorageSync('userInfo');

      socketService.send({
        type: 'createRoom',
        name: roomName,
        initialFund: parseFloat(initialFund),
        playerCount: parseInt(playerCount),
        openid: userInfo.openid,
        nickname: userInfo.nickname
      });

      uni.showLoading({ title: '创建中...' });
    }
  },

  onLoad() {
    socketService.on('roomCreated', (data) => {
      uni.hideLoading();
      // 处理房间创建成功
    });

    socketService.on('error', (data) => {
      uni.hideLoading();
      uni.showToast({ title: data.message, icon: 'none' });
    });
  },

  onUnload() {
    socketService.off('roomCreated');
    socketService.off('error');
  }
}
</script>

<style scoped>
.container {
  min-height: 100vh;
  background: #f5f5f5;
  padding: 30rpx;
}

.form-section {
  background: #fff;
  border-radius: 20rpx;
  padding: 30rpx;
  margin-bottom: 40rpx;
}

.form-item {
  margin-bottom: 40rpx;
}

.form-item:last-child {
  margin-bottom: 0;
}

.label {
  display: block;
  font-size: 28rpx;
  color: #333;
  margin-bottom: 20rpx;
}

.input {
  width: 100%;
  height: 80rpx;
  border: 2rpx solid #e5e5e5;
  border-radius: 10rpx;
  padding: 0 20rpx;
  font-size: 28rpx;
  box-sizing: border-box;
}

.btn-create {
  width: 100%;
  height: 90rpx;
  background: #1890ff;
  color: #fff;
  border: none;
  border-radius: 45rpx;
  font-size: 32rpx;
  font-weight: bold;
}
</style>
```

**Step 3: 提交**

```bash
git add src/pages/room/create/
git commit -m "feat: migrate create room page to uni-app"
```

---

## Task 5: 迁移房间页面 (room)

**Files:**
- Create: `src/pages/room/room.vue`

**Step 1: 创建 room.vue 页面**

创建 `src/pages/room/room.vue`:
```vue
<template>
  <view class="container">
    <view class="room-header">
      <text class="room-name">{{ room.name }}</text>
      <text class="room-code">邀请码: {{ room.code }}</text>
    </view>

    <view class="tabs">
      <view
        class="tab-item"
        :class="{ active: currentTab === 'fund' }"
        @tap="switchTab"
        data-tab="fund"
      >
        <text>资金</text>
      </view>
      <view
        class="tab-item"
        :class="{ active: currentTab === 'tea' }"
        @tap="switchTab"
        data-tab="tea"
      >
        <text>茶水</text>
      </view>
      <view
        class="tab-item"
        :class="{ active: currentTab === 'settle' }"
        @tap="switchTab"
        data-tab="settle"
      >
        <text>结算</text>
      </view>
    </view>

    <view class="tab-content">
      <view v-if="currentTab === 'fund'" class="content">
        <!-- 资金内容 -->
        <text>资金管理</text>
      </view>
      <view v-if="currentTab === 'tea'" class="content">
        <!-- 茶水内容 -->
        <text>茶水费用</text>
      </view>
      <view v-if="currentTab === 'settle'" class="content">
        <!-- 结算内容 -->
        <text>结算</text>
      </view>
    </view>
  </view>
</template>

<script>
import socketService from '@/utils/socket.js'

export default {
  data() {
    return {
      room: {},
      currentTab: 'fund'
    }
  },

  onLoad() {
    const room = uni.getStorageSync('currentRoom');
    if (room) {
      this.setData({ room });
    }
    this.setupListeners();
  },

  setupListeners() {
    socketService.on('roomUpdated', (data) => {
      this.setData({ room: data.room });
      uni.setStorageSync('currentRoom', data.room);
    });
  },

  methods: {
    switchTab(e) {
      const tab = e.currentTarget.dataset.tab;
      this.setData({ currentTab: tab });
    }
  },

  onUnload() {
    socketService.off('roomUpdated');
  }
}
</script>

<style scoped>
.container {
  min-height: 100vh;
  background: #f5f5f5;
}

.room-header {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: 40rpx 30rpx;
  text-align: center;
}

.room-name {
  display: block;
  font-size: 40rpx;
  font-weight: bold;
  color: #fff;
  margin-bottom: 10rpx;
}

.room-code {
  display: block;
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.8);
}

.tabs {
  display: flex;
  background: #fff;
  border-bottom: 1rpx solid #e5e5e5;
}

.tab-item {
  flex: 1;
  text-align: center;
  padding: 30rpx 0;
  position: relative;
}

.tab-item text {
  font-size: 28rpx;
  color: #666;
}

.tab-item.active text {
  color: #1890ff;
  font-weight: bold;
}

.tab-item.active::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 60rpx;
  height: 4rpx;
  background: #1890ff;
  border-radius: 2rpx;
}

.tab-content {
  padding: 30rpx;
}

.content {
  background: #fff;
  border-radius: 20rpx;
  padding: 40rpx;
  min-height: 400rpx;
}
</style>
```

**Step 2: 提交**

```bash
git add src/pages/room/room.vue
git commit -m "feat: migrate room page to uni-app"
```

---

## Task 6: 迁移资金页面 (fund)

**Files:**
- Create: `src/pages/fund/fund.vue`

**Step 1: 创建 fund.vue 页面**

创建 `src/pages/fund/fund.vue`:
```vue
<template>
  <view class="container">
    <view class="fund-info">
      <text class="label">当前资金</text>
      <text class="amount">¥{{ currentFund }}</text>
    </view>

    <view class="action-buttons">
      <button class="btn-add" @tap="showAddDialog">增加资金</button>
      <button class="btn-subtract" @tap="showSubtractDialog">减少资金</button>
    </view>

    <view class="history-section">
      <text class="section-title">资金记录</text>
      <view class="history-list">
        <view
          class="history-item"
          v-for="record in fundHistory"
          :key="record.id"
        >
          <view class="record-info">
            <text class="record-desc">{{ record.description }}</text>
            <text class="record-time">{{ record.time }}</text>
          </view>
          <text
            class="record-amount"
            :class="{ positive: record.amount > 0, negative: record.amount < 0 }"
          >
            {{ record.amount > 0 ? '+' : '' }}{{ record.amount }}
          </text>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
export default {
  data() {
    return {
      currentFund: 0,
      fundHistory: []
    }
  },

  onLoad() {
    this.loadFundData();
  },

  methods: {
    loadFundData() {
      const room = uni.getStorageSync('currentRoom');
      if (room && room.fund) {
        this.setData({
          currentFund: room.fund.current || 0,
          fundHistory: room.fund.history || []
        });
      }
    },

    showAddDialog() {
      uni.showModal({
        title: '增加资金',
        content: '请输入增加金额',
        editable: true,
        placeholderText: '请输入金额',
        success: (res) => {
          if (res.confirm && res.content) {
            this.updateFund(parseFloat(res.content));
          }
        }
      });
    },

    showSubtractDialog() {
      uni.showModal({
        title: '减少资金',
        content: '请输入减少金额',
        editable: true,
        placeholderText: '请输入金额',
        success: (res) => {
          if (res.confirm && res.content) {
            this.updateFund(-parseFloat(res.content));
          }
        }
      });
    },

    updateFund(amount) {
      if (isNaN(amount)) {
        uni.showToast({ title: '请输入有效金额', icon: 'none' });
        return;
      }

      // 更新资金逻辑
      const newFund = this.currentFund + amount;
      this.setData({ currentFund: newFund });

      // 添加记录
      const record = {
        id: Date.now(),
        description: amount > 0 ? '资金增加' : '资金减少',
        amount: amount,
        time: new Date().toLocaleString()
      };
      this.setData({
        fundHistory: [record, ...this.fundHistory]
      });

      uni.showToast({ title: '操作成功', icon: 'success' });
    }
  }
}
</script>

<style scoped>
.container {
  min-height: 100vh;
  background: #f5f5f5;
  padding: 30rpx;
}

.fund-info {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 20rpx;
  padding: 50rpx;
  text-align: center;
  margin-bottom: 30rpx;
}

.label {
  display: block;
  font-size: 28rpx;
  color: rgba(255, 255, 255, 0.8);
  margin-bottom: 20rpx;
}

.amount {
  display: block;
  font-size: 60rpx;
  font-weight: bold;
  color: #fff;
}

.action-buttons {
  display: flex;
  gap: 20rpx;
  margin-bottom: 30rpx;
}

.btn-add, .btn-subtract {
  flex: 1;
  height: 80rpx;
  border-radius: 40rpx;
  font-size: 28rpx;
  border: none;
}

.btn-add {
  background: #52c41a;
  color: #fff;
}

.btn-subtract {
  background: #ff4d4f;
  color: #fff;
}

.history-section {
  background: #fff;
  border-radius: 20rpx;
  padding: 30rpx;
}

.section-title {
  display: block;
  font-size: 32rpx;
  font-weight: bold;
  color: #333;
  margin-bottom: 20rpx;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}

.history-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20rpx 0;
  border-bottom: 1rpx solid #f0f0f0;
}

.record-info {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.record-desc {
  font-size: 28rpx;
  color: #333;
}

.record-time {
  font-size: 24rpx;
  color: #999;
}

.record-amount {
  font-size: 32rpx;
  font-weight: bold;
}

.record-amount.positive {
  color: #52c41a;
}

.record-amount.negative {
  color: #ff4d4f;
}
</style>
```

**Step 2: 提交**

```bash
git add src/pages/fund/fund.vue
git commit -m "feat: migrate fund page to uni-app"
```

---

## Task 7: 迁移茶水页面 (tea)

**Files:**
- Create: `src/pages/tea/tea.vue`

**Step 1: 创建 tea.vue 页面**

创建 `src/pages/tea/tea.vue`:
```vue
<template>
  <view class="container">
    <view class="tea-info">
      <text class="label">茶水费用</text>
      <text class="amount">¥{{ teaFee }}</text>
    </view>

    <button class="btn-add" @tap="addTeaFee">添加茶水费</button>

    <view class="history-section">
      <text class="section-title">茶水记录</text>
      <view class="history-list">
        <view
          class="history-item"
          v-for="record in teaHistory"
          :key="record.id"
        >
          <view class="record-info">
            <text class="record-desc">{{ record.description }}</text>
            <text class="record-time">{{ record.time }}</text>
          </view>
          <text class="record-amount">¥{{ record.amount }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
export default {
  data() {
    return {
      teaFee: 0,
      teaHistory: []
    }
  },

  onLoad() {
    this.loadTeaData();
  },

  methods: {
    loadTeaData() {
      const room = uni.getStorageSync('currentRoom');
      if (room && room.tea) {
        this.setData({
          teaFee: room.tea.total || 0,
          teaHistory: room.tea.history || []
        });
      }
    },

    addTeaFee() {
      uni.showModal({
        title: '添加茶水费',
        content: '请输入茶水费用金额',
        editable: true,
        placeholderText: '请输入金额',
        success: (res) => {
          if (res.confirm && res.content) {
            const amount = parseFloat(res.content);
            if (isNaN(amount) || amount <= 0) {
              uni.showToast({ title: '请输入有效金额', icon: 'none' });
              return;
            }
            this.updateTeaFee(amount);
          }
        }
      });
    },

    updateTeaFee(amount) {
      const newFee = this.teaFee + amount;
      this.setData({ teaFee: newFee });

      const record = {
        id: Date.now(),
        description: '茶水费用',
        amount: amount,
        time: new Date().toLocaleString()
      };
      this.setData({
        teaHistory: [record, ...this.teaHistory]
      });

      uni.showToast({ title: '添加成功', icon: 'success' });
    }
  }
}
</script>

<style scoped>
.container {
  min-height: 100vh;
  background: #f5f5f5;
  padding: 30rpx;
}

.tea-info {
  background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
  border-radius: 20rpx;
  padding: 50rpx;
  text-align: center;
  margin-bottom: 30rpx;
}

.label {
  display: block;
  font-size: 28rpx;
  color: rgba(255, 255, 255, 0.8);
  margin-bottom: 20rpx;
}

.amount {
  display: block;
  font-size: 60rpx;
  font-weight: bold;
  color: #fff;
}

.btn-add {
  width: 100%;
  height: 80rpx;
  background: #f5576c;
  color: #fff;
  border: none;
  border-radius: 40rpx;
  font-size: 28rpx;
  margin-bottom: 30rpx;
}

.history-section {
  background: #fff;
  border-radius: 20rpx;
  padding: 30rpx;
}

.section-title {
  display: block;
  font-size: 32rpx;
  font-weight: bold;
  color: #333;
  margin-bottom: 20rpx;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}

.history-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20rpx 0;
  border-bottom: 1rpx solid #f0f0f0;
}

.record-info {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.record-desc {
  font-size: 28rpx;
  color: #333;
}

.record-time {
  font-size: 24rpx;
  color: #999;
}

.record-amount {
  font-size: 32rpx;
  font-weight: bold;
  color: #f5576c;
}
</style>
```

**Step 2: 提交**

```bash
git add src/pages/tea/tea.vue
git commit -m "feat: migrate tea page to uni-app"
```

---

## Task 8: 迁移结算页面 (settle)

**Files:**
- Create: `src/pages/settle/settle.vue`

**Step 1: 创建 settle.vue 页面**

创建 `src/pages/settle/settle.vue`:
```vue
<template>
  <view class="container">
    <view class="summary-section">
      <text class="section-title">结算概览</text>
      <view class="summary-card">
        <view class="summary-item">
          <text class="label">总支出</text>
          <text class="value">¥{{ totalExpense }}</text>
        </view>
        <view class="summary-item">
          <text class="label">人均</text>
          <text class="value">¥{{ perPerson }}</text>
        </view>
      </view>
    </view>

    <view class="settle-section">
      <text class="section-title">结算明细</text>
      <view class="settle-list">
        <view
          class="settle-item"
          v-for="player in players"
          :key="player.id"
        >
          <text class="player-name">{{ player.name }}</text>
          <view class="player-info">
            <text class="player-amount" :class="player.amount >= 0 ? 'positive' : 'negative'">
              {{ player.amount >= 0 ? '+' : '' }}¥{{ player.amount }}
            </text>
            <text class="player-status">{{ player.status }}</text>
          </view>
        </view>
      </view>
    </view>

    <button class="btn-settle" @tap="confirmSettle">确认结算</button>
  </view>
</template>

<script>
export default {
  data() {
    return {
      totalExpense: 0,
      perPerson: 0,
      players: []
    }
  },

  onLoad() {
    this.calculateSettlement();
  },

  methods: {
    calculateSettlement() {
      const room = uni.getStorageSync('currentRoom');
      if (!room) return;

      const fund = room.fund?.current || 0;
      const tea = room.tea?.total || 0;
      const total = fund + tea;
      const playerCount = room.playerCount || 1;
      const avg = total / playerCount;

      this.setData({
        totalExpense: total.toFixed(2),
        perPerson: avg.toFixed(2)
      });

      // 生成玩家结算列表
      const players = [];
      for (let i = 0; i < playerCount; i++) {
        players.push({
          id: i,
          name: `玩家${i + 1}`,
          amount: (avg - (fund / playerCount)).toFixed(2),
          status: '待结算'
        });
      }
      this.setData({ players });
    },

    confirmSettle() {
      uni.showModal({
        title: '确认结算',
        content: '确认完成本次结算？',
        success: (res) => {
          if (res.confirm) {
            uni.showToast({ title: '结算成功', icon: 'success' });
            setTimeout(() => {
              uni.navigateBack();
            }, 1500);
          }
        }
      });
    }
  }
}
</script>

<style scoped>
.container {
  min-height: 100vh;
  background: #f5f5f5;
  padding: 30rpx;
}

.section-title {
  display: block;
  font-size: 32rpx;
  font-weight: bold;
  color: #333;
  margin-bottom: 20rpx;
}

.summary-section {
  margin-bottom: 30rpx;
}

.summary-card {
  background: #fff;
  border-radius: 20rpx;
  padding: 30rpx;
  display: flex;
  justify-content: space-around;
}

.summary-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
}

.summary-item .label {
  font-size: 26rpx;
  color: #999;
}

.summary-item .value {
  font-size: 40rpx;
  font-weight: bold;
  color: #1890ff;
}

.settle-section {
  margin-bottom: 30rpx;
}

.settle-list {
  background: #fff;
  border-radius: 20rpx;
  padding: 20rpx;
}

.settle-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 25rpx 20rpx;
  border-bottom: 1rpx solid #f0f0f0;
}

.settle-item:last-child {
  border-bottom: none;
}

.player-name {
  font-size: 28rpx;
  color: #333;
}

.player-info {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8rpx;
}

.player-amount {
  font-size: 32rpx;
  font-weight: bold;
}

.player-amount.positive {
  color: #52c41a;
}

.player-amount.negative {
  color: #ff4d4f;
}

.player-status {
  font-size: 24rpx;
  color: #999;
}

.btn-settle {
  width: 100%;
  height: 90rpx;
  background: #1890ff;
  color: #fff;
  border: none;
  border-radius: 45rpx;
  font-size: 32rpx;
  font-weight: bold;
}
</style>
```

**Step 2: 提交**

```bash
git add src/pages/settle/settle.vue
git commit -m "feat: migrate settle page to uni-app"
```

---

## Task 9: 创建通用样式文件

**Files:**
- Create: `src/static/common.css`

**Step 1: 创建 common.css**

创建 `src/static/common.css`:
```css
/* 全局样式 */

page {
  background-color: #f5f5f5;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif;
}

view {
  box-sizing: border-box;
}

text {
  box-sizing: border-box;
}

button::after {
  border: none;
}

input {
  outline: none;
}
```

**Step 2: 提交**

```bash
git add src/static/common.css
git commit -m "feat: add common styles"
```

---

## Task 10: 配置 H5 构建

**Files:**
- Create: `vite.config.js`

**Step 1: 创建 Vite 配置文件**

创建 `vite.config.js`:
```javascript
import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'

export default defineConfig({
  plugins: [uni()],
  server: {
    port: 8081,
    host: '0.0.0.0'
  },
  build: {
    outDir: 'unpackage/dist/build/h5',
    assetsDir: 'static'
  }
})
```

**Step 2: 更新 package.json scripts**

更新 `package.json`:
```json
{
  "scripts": {
    "dev:h5": "uni --platform h5",
    "build:h5": "uni build --platform h5"
  }
}
```

**Step 3: 测试 H5 构建**

```bash
npm run build:h5
```

预期输出: 在 `unpackage/dist/build/h5` 目录生成 H5 构建产物

**Step 4: 提交**

```bash
git add vite.config.js package.json
git commit -m "feat: configure H5 build"
```

---

## Task 11: 创建 Cordova Android 项目

**Files:**
- Create: `platforms/android/config.xml`
- Create: `platforms/android/www/index.html`

**Step 1: 安装 Cordova CLI**

```bash
npm install -g cordova
```

**Step 2: 创建 Cordova 项目**

```bash
cordova create platforms/android com.example.scorer Scorer
```

**Step 3: 添加 Android 平台**

```bash
cd platforms/android
cordova platform add android
```

**Step 4: 配置 config.xml**

编辑 `platforms/android/config.xml`:
```xml
<?xml version='1.0' encoding='utf-8'?>
<widget id="com.example.scorer" version="1.0.0" xmlns="http://www.w3.org/ns/widgets" xmlns:cdv="http://cordova.apache.org/ns/1.0">
    <name>计分器</name>
    <description>房间账目管理应用</description>
    <author>Your Name</author>
    <content src="index.html" />

    <access origin="*" />
    <allow-navigation href="*" />
    <allow-intent href="http://*/*" />
    <allow-intent href="https://*/*" />

    <preference name="StatusBarOverlaysWebView" value="true" />
    <preference name="StatusBarBackgroundColor" value="#1890ff" />
    <preference name="Orientation" value="portrait" />

    <platform name="android">
        <allow-intent href="market:*" />
        <preference name="android-minSdkVersion" value="21" />
        <preference name="android-targetSdkVersion" value="33" />
    </platform>
</widget>
```

**Step 5: 安装必需插件**

```bash
cd platforms/android
cordova plugin add cordova-plugin-statusbar
cordova plugin add cordova-plugin-whitelist
cordova plugin add cordova-plugin-network-information
cordova plugin add cordova-plugin-device
cordova plugin add cordova-plugin-splashscreen
```

**Step 6: 提交**

```bash
git add platforms/android/
git commit -m "feat: create Cordova Android project"
```

---

## Task 12: 创建构建脚本

**Files:**
- Create: `scripts/copy-to-cordova.js`
- Create: `scripts/build-apk.sh`

**Step 1: 创建复制脚本**

创建 `scripts/copy-to-cordova.js`:
```javascript
const fs = require('fs');
const path = require('path');

const sourceDir = path.resolve(__dirname, '../unpackage/dist/build/h5');
const targetDir = path.resolve(__dirname, '../platforms/android/www');

function copyDirectory(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }

  const entries = fs.readdirSync(src, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyDirectory(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

console.log('Copying H5 build to Cordova www directory...');

if (fs.existsSync(sourceDir)) {
  // 清空目标目录
  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
  }

  copyDirectory(sourceDir, targetDir);
  console.log('Copy completed!');
} else {
  console.error('Source directory does not exist. Please build H5 first.');
  process.exit(1);
}
```

**Step 2: 创建构建脚本**

创建 `scripts/build-apk.sh`:
```bash
#!/bin/bash

echo "Building H5..."
npm run build:h5

echo "Copying to Cordova..."
node scripts/copy-to-cordova.js

echo "Building APK..."
cd platforms/android
cordova build android

echo "APK built successfully!"
echo "Location: platforms/android/app/build/outputs/apk/"
```

**Step 3: 添加执行权限**

```bash
chmod +x scripts/build-apk.sh
```

**Step 4: 更新 package.json**

更新 `package.json`:
```json
{
  "scripts": {
    "build:h5": "uni build --platform h5",
    "copy:cordova": "node scripts/copy-to-cordova.js",
    "build:apk": "bash scripts/build-apk.sh"
  }
}
```

**Step 5: 提交**

```bash
git add scripts/ package.json
git commit -m "feat: add build scripts for Cordova APK"
```

---

## Task 13: 创建 README 文档

**Files:**
- Create: `README.md`

**Step 1: 创建 README.md**

创建 `README.md`:
```markdown
# 计分器 H5 应用

基于 uni-app 开发的计分器应用，支持 H5 和 Android 平台。

## 功能特性

- 创建/加入房间
- 资金管理
- 茶水费用记录
- 结算功能
- 实时 WebSocket 通信

## 开发

### 安装依赖

\`\`\`bash
npm install
\`\`\`

### H5 开发

\`\`\`bash
npm run dev:h5
\`\`\`

### 构建 H5

\`\`\`bash
npm run build:h5
\`\`\`

## Android APK 构建

### 前置要求

- Node.js
- Android SDK
- Gradle

### 构建步骤

\`\`\`bash
# 1. 构建 H5 并复制到 Cordova
npm run copy:cordova

# 2. 构建 APK
cd platforms/android
cordova build android

# 或使用一键构建脚本
npm run build:apk
\`\`\`

### APK 输出位置

\`\`\`
platforms/android/app/build/outputs/apk/
\`\`\`

## 项目结构

\`\`\`
src/
├── pages/           # 页面
│   ├── index/       # 首页
│   ├── room/        # 房间相关页面
│   ├── fund/        # 资金管理
│   ├── tea/         # 茶水费用
│   └── settle/      # 结算
├── components/      # 组件
├── utils/           # 工具类
├── static/          # 静态资源
├── App.vue          # 根组件
├── main.js          # 入口文件
├── manifest.json    # uni-app 配置
└── pages.json       # 页面配置

platforms/
└── android/         # Cordova Android 项目
\`\`\`

## 技术栈

- uni-app
- Vue.js
- Cordova
- WebSocket

## WebSocket 服务器

默认连接到 `ws://localhost:8080`，请确保服务器运行。
\`\`\`

**Step 2: 提交**

```bash
git add README.md
git commit -m "docs: add README documentation"
```

---

## Task 14: 验证和测试

**Files:**
- None (verification task)

**Step 1: 运行 H5 开发服务器**

```bash
npm run dev:h5
```

预期: 服务器在 http://localhost:8081 启动，可以在浏览器中访问

**Step 2: 测试页面功能**

在浏览器中测试:
- [ ] 首页显示正常
- [ ] WebSocket 连接成功
- [ ] 创建房间功能正常
- [ ] 各页面跳转正常

**Step 3: 构建 H5 生产版本**

```bash
npm run build:h5
```

预期: 在 `unpackage/dist/build/h5` 生成构建文件

**Step 4: 测试 Cordova 复制脚本**

```bash
npm run copy:cordova
```

预期: H5 文件被复制到 `platforms/android/www`

**Step 5: 构建 APK（需要 Android SDK）**

```bash
cd platforms/android
cordova build android
```

预期: 在 `platforms/android/app/build/outputs/apk/` 生成 APK 文件

**Step 6: 最终提交**

```bash
git add .
git commit -m "feat: complete miniprogram to H5 + Cordova migration"
```

---

## 完成检查清单

- [ ] uni-app 项目结构创建完成
- [ ] 所有 6 个页面迁移完成
- [ ] socketService 工具类适配完成
- [ ] H5 构建配置完成
- [ ] Cordova Android 项目创建完成
- [ ] 构建脚本创建完成
- [ ] README 文档完成
- [ ] H5 功能测试通过
- [ ] APK 构建成功

---

## 风险提示

1. **WebSocket 连接**: 确保服务器在 `ws://localhost:8080` 运行
2. **Android SDK**: 构建 APK 需要安装 Android SDK 和配置环境变量
3. **网络权限**: Android 需要在 manifest 中配置网络权限
4. **本地存储**: localStorage 有容量限制
