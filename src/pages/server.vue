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

      <view class="remote-card">
        <text class="remote-title">🌍 连接远程服务器</text>
        <text class="remote-hint">
          填写已部署服务器的地址（如 http://1.2.3.4:19721），即可加入远程房间与网页端玩家互通；不填则使用本机内嵌服务器。
        </text>
        <input
          class="remote-input"
          placeholder="http://服务器IP:19721"
          v-model="remoteServerUrl"
        />
        <view class="remote-actions">
          <button class="remote-btn primary" @tap="saveRemoteServer">
            保存
          </button>
          <button
            class="remote-btn test"
            @tap="testRemoteServer"
            :disabled="testing"
          >
            <text>{{ testing ? '测试中...' : '测试连接' }}</text>
          </button>
          <button
            class="remote-btn secondary"
            @tap="clearRemoteServer"
            v-if="remoteServerUrl"
          >
            恢复默认
          </button>
        </view>
        <text
          class="remote-result"
          :class="testOk ? 'result-ok' : 'result-fail'"
          v-if="testResult"
          >{{ testResult }}</text
        >
        <text class="remote-current" v-if="effectiveServerUrl">
          下次连接使用：{{ effectiveServerUrl }}
        </text>
      </view>

      <view class="info-section" v-if="serverInfo">
        <text class="section-title">📱 分享给其他人</text>

        <view class="url-box">
          <text class="url-text">{{ serverInfo.lanUrl }}</text>
          <button class="copy-btn" @tap="copyUrl">复制</button>
        </view>

        <view class="steps">
          <text class="step-title">使用步骤：</text>
          <text class="step-item">1. 把上方网址发给别人（或复制邀请链接）</text>
          <text class="step-item">2. 对方用浏览器打开网址</text>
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

// APP 内嵌服务器的本机 HTTP 地址（embedded-server 默认端口）
const EMBEDDED_HTTP = 'http://localhost:19721';

export default {
  data() {
    return {
      serverRunning: false,
      serverInfo: null,
      remoteServerUrl: '',
      effectiveServerUrl: '',
      testing: false,
      testResult: '',
      testOk: false
    };
  },

  onLoad() {
    const saved = uni.getStorageSync('customServerUrl');
    if (saved) {
      this.remoteServerUrl = saved;
    }
    this.effectiveServerUrl = socketService.serverUrl || '';

    // 注册内嵌服务器就绪监听（页面生命周期内仅一次）
    if (typeof document !== 'undefined') {
      this.onServerReady = (event) => {
        this.markRunning(event && event.detail ? event.detail : null);
      };
      document.addEventListener('nodejs-server-ready', this.onServerReady);
    }

    this.checkServerStatus();
  },

  onShow() {
    // 从创建页/房间页返回时刷新状态
    this.checkServerStatus();
  },

  onUnload() {
    if (typeof document !== 'undefined' && this.onServerReady) {
      document.removeEventListener('nodejs-server-ready', this.onServerReady);
      this.onServerReady = null;
    }
  },

  methods: {
    // ---------- 内嵌服务器状态 ----------
    checkServerStatus() {
      if (!socketService.isEmbeddedRuntime()) {
        return;
      }

      // 1) 启动时已推送的信息（bridge 可用时立即可用）
      if (typeof window !== 'undefined' && window.nodejsServerInfo) {
        this.markRunning(window.nodejsServerInfo);
        return;
      }

      // 2) HTTP 探测（不依赖 cordova-bridge；启动中会自动重试）
      this.probeEmbeddedServer();
    },

    markRunning(info) {
      this.serverRunning = true;
      if (info && (info.lanUrl || info.lanIp)) {
        this.serverInfo = info;
      } else if (!this.serverInfo) {
        this.getServerInfo();
      }
    },

    probeEmbeddedServer(retry = 0) {
      if (this.serverRunning && this.serverInfo) {
        return;
      }
      uni.request({
        url: EMBEDDED_HTTP + '/api/server-info',
        timeout: 2500,
        success: (res) => {
          if (res.statusCode === 200 && res.data && (res.data.lanUrl || res.data.lanIp)) {
            this.markRunning(res.data);
          } else if (retry < 10 && !this.serverRunning) {
            setTimeout(() => this.probeEmbeddedServer(retry + 1), 800);
          } else {
            this.fallbackRunningState();
          }
        },
        fail: () => {
          if (retry < 10 && !this.serverRunning) {
            setTimeout(() => this.probeEmbeddedServer(retry + 1), 800);
          } else {
            this.fallbackRunningState();
          }
        }
      });
    },

    // 探测反复失败但引擎确已启动（如旧版 APK 无 CORS 头）时，不再误报未启动
    fallbackRunningState() {
      if (!this.serverRunning && typeof window !== 'undefined' && window.nodejsReady) {
        this.serverRunning = true;
      }
    },

    startServer() {
      // 运行时判断（APK 跑的是 H5 构建，编译期 #ifdef APP-PLUS 不会生效）
      if (typeof window !== 'undefined' && window.nodejs) {
        if (typeof window.nodejsReady !== 'undefined' && window.nodejsReady) {
          uni.showToast({ title: '服务器已在运行', icon: 'none' });
          this.probeEmbeddedServer();
          return;
        }

        window.nodejs.start('main.js', (err) => {
          if (err) {
            const message = err && err.message ? err.message : String(err);
            // 引擎已在运行（整页刷新后再次 start）视为成功
            if (/already started/i.test(message)) {
              this.afterStart();
              return;
            }
            uni.showToast({ title: '启动失败: ' + message, icon: 'none' });
            return;
          }
          this.afterStart();
        });
      } else {
        uni.showToast({
          title: '网页端无需启动：部署服务器后用邀请链接加入（本地开发运行 npm run server）',
          icon: 'none',
          duration: 3000
        });
      }
    },

    afterStart() {
      this.serverRunning = true;
      this.probeEmbeddedServer();
    },

    getServerInfo() {
      uni.request({
        url: EMBEDDED_HTTP + '/api/server-info',
        timeout: 2500,
        success: (res) => {
          if (res.data && (res.data.lanUrl || res.data.lanIp)) {
            this.serverInfo = res.data;
          }
        }
      });
    },

    // ---------- 远程服务器 ----------
    saveRemoteServer() {
      const value = (this.remoteServerUrl || '').trim();
      if (!value) {
        uni.showToast({ title: '请输入服务器地址', icon: 'none' });
        return;
      }
      const normalized = socketService.normalizeServerUrl(value);
      if (!normalized) {
        uni.showToast({ title: '地址格式不正确', icon: 'none' });
        return;
      }
      socketService.setCustomServerUrl(value);
      this.effectiveServerUrl = socketService.serverUrl || '';
      uni.showToast({ title: '已保存，下次连接生效', icon: 'success' });
    },

    async testRemoteServer() {
      const value = (this.remoteServerUrl || '').trim();
      if (!value) {
        uni.showToast({ title: '请输入服务器地址', icon: 'none' });
        return;
      }

      const normalized = socketService.normalizeServerUrl(value);
      if (!normalized) {
        this.showTestResult(false, '地址格式不正确');
        return;
      }

      const httpBase = normalized
        .replace(/^wss:\/\//i, 'https://')
        .replace(/^ws:\/\//i, 'http://');

      this.testing = true;
      this.testResult = '';

      // 1) HTTP 探测 /api/server-info（验证端口可达 + 确认是计分器服务）
      const http = await this.requestInfo(httpBase);

      if (http && http.data && http.data.port) {
        this.testing = false;
        this.showTestResult(
          true,
          `✓ 连接成功：${http.data.lanUrl || httpBase}，可保存后加入房间`
        );
        return;
      }

      // 2) HTTP 不通时再试 WebSocket 握手（不受 CORS 限制；服务器经反代或旧版本时 HTTP 可能失败）
      const ws = await this.probeWebSocket(normalized);
      this.testing = false;
      if (ws.ok) {
        this.showTestResult(true, '✓ 连接成功（WebSocket 可用），可保存后加入房间');
      } else {
        const httpMsg = http ? http.errMsg : '未执行';
        this.showTestResult(
          false,
          `✗ 连接失败。HTTP 探测: ${httpMsg}；WebSocket: ${ws.errMsg}。请检查地址与端口、服务器是否启动、防火墙是否放行，以及手机网络能否访问该服务器`
        );
      }
    },

    requestInfo(httpBase) {
      return new Promise((resolve) => {
        uni.request({
          url: httpBase.replace(/\/+$/, '') + '/api/server-info',
          timeout: 6000,
          success: (res) => {
            if (res.statusCode === 200 && res.data && res.data.port) {
              resolve({ ok: true, data: res.data });
            } else {
              resolve({ ok: false, errMsg: 'HTTP ' + res.statusCode });
            }
          },
          fail: (err) => resolve({
            ok: false,
            errMsg: err && err.errMsg ? err.errMsg : 'request:fail'
          })
        });
      });
    },

    probeWebSocket(wsUrl) {
      return new Promise((resolve) => {
        let settled = false;
        const done = (ok, errMsg) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          try { if (ws) ws.close(); } catch (e) { /* ignore */ }
          resolve({ ok, errMsg: errMsg || '' });
        };
        const timer = setTimeout(() => done(false, '握手超时（6 秒无响应）'), 6000);
        let ws = null;
        try {
          // H5 构建（含 APK WebView）优先用原生 WebSocket，行为最可预测
          if (typeof window !== 'undefined' && typeof window.WebSocket === 'function') {
            ws = new window.WebSocket(wsUrl);
            ws.onopen = () => done(true);
            ws.onerror = () => done(false, '握手失败（被拒绝或网络不可达）');
          } else {
            const task = uni.connectSocket({ url: wsUrl, complete: () => {} });
            if (!task) {
              done(false, '无法创建 WebSocket');
              return;
            }
            ws = task;
            task.onOpen(() => done(true));
            task.onError(() => done(false, '握手失败'));
          }
        } catch (e) {
          done(false, e && e.message ? e.message : '创建 WebSocket 异常');
        }
      });
    },

    showTestResult(ok, message) {
      this.testOk = ok;
      this.testResult = message;
    },

    clearRemoteServer() {
      socketService.setCustomServerUrl(null);
      this.remoteServerUrl = '';
      this.effectiveServerUrl = socketService.serverUrl || '';
      this.testResult = '';
      uni.showToast({ title: '已恢复默认服务器', icon: 'success' });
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
      uni.reLaunch({ url: '/pages/index' });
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

.remote-card {
  background: #fff;
  border-radius: 20rpx;
  padding: 40rpx;
  margin-bottom: 30rpx;
}

.remote-title {
  display: block;
  font-size: 32rpx;
  font-weight: bold;
  color: #333;
  margin-bottom: 15rpx;
}

.remote-hint {
  display: block;
  font-size: 24rpx;
  color: #999;
  line-height: 38rpx;
  margin-bottom: 20rpx;
}

.remote-input {
  width: 100%;
  height: 80rpx;
  background: #f5f6fa;
  border-radius: 12rpx;
  padding: 0 25rpx;
  font-size: 26rpx;
  color: #333;
  margin-bottom: 20rpx;
  box-sizing: border-box;
}

.remote-actions {
  display: flex;
  gap: 15rpx;
}

.remote-btn {
  flex: 1;
  height: 75rpx;
  line-height: 75rpx;
  border-radius: 12rpx;
  font-size: 26rpx;
  font-weight: bold;
  border: none;
  padding: 0;
}

.remote-btn.primary {
  background: #667eea;
  color: #fff;
}

.remote-btn.test {
  background: #e6fffb;
  color: #08979c;
}

.remote-btn.secondary {
  background: #f0f2ff;
  color: #667eea;
}

.remote-result {
  display: block;
  font-size: 24rpx;
  line-height: 36rpx;
  margin-top: 15rpx;
  word-break: break-all;
}

.remote-result.result-ok {
  color: #52c41a;
}

.remote-result.result-fail {
  color: #ff4d4f;
}

.remote-current {
  display: block;
  font-size: 24rpx;
  color: #52c41a;
  margin-top: 15rpx;
  word-break: break-all;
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
  font-size: 26rpx;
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
