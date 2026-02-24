<template>
  <view class="container">
    <!-- 头部 -->
    <view class="header">
      <text class="title">🎯 计分器</text>
      <text class="subtitle">轻松管理房间账目</text>
    </view>

    <!-- 操作按钮 -->
    <view class="action-section">
      <button class="btn-primary" @tap="createRoom">
        <text class="btn-icon">🏠</text>
        <text class="btn-text">创建房间</text>
      </button>
      <button class="btn-secondary" @tap="showJoinDialog">
        <text class="btn-icon">🔑</text>
        <text class="btn-text">加入房间</text>
      </button>
    </view>

    <!-- 最近房间 -->
    <view class="recent-section" v-if="recentRooms.length > 0">
      <text class="section-title">📌 最近加入</text>
      <view class="room-list">
        <view
          class="room-item"
          v-for="item in recentRooms"
          :key="item.inviteCode"
          @tap="joinRoomById"
          :data-room="item"
        >
          <view class="room-icon">🏠</view>
          <view class="room-info">
            <text class="room-name">{{ item.name }}</text>
            <text class="room-code">邀请码: {{ item.inviteCode }}</text>
          </view>
          <view class="room-arrow">→</view>
        </view>
      </view>
    </view>

    <!-- 使用说明 -->
    <view class="tips-section">
      <text class="tips-title">💡 使用指南</text>
      <view class="tips-list">
        <view class="tip-item">
          <text class="tip-number">1</text>
          <text class="tip-text">点击"创建房间"建立新房间</text>
        </view>
        <view class="tip-item">
          <text class="tip-number">2</text>
          <text class="tip-text">分享邀请码给朋友加入</text>
        </view>
        <view class="tip-item">
          <text class="tip-number">3</text>
          <text class="tip-text">在房间内管理资金和茶水</text>
        </view>
        <view class="tip-item">
          <text class="tip-number">4</text>
          <text class="tip-text">使用结算功能快速算账</text>
        </view>
      </view>
    </view>

    <!-- 加入房间弹窗 -->
    <view class="modal" v-if="showModal">
      <view class="modal-mask" @tap="hideModal"></view>
      <view class="modal-content">
        <text class="modal-title">🔑 加入房间</text>

        <view class="input-group">
          <text class="input-label">你的昵称</text>
          <input
            class="input-field"
            placeholder="请输入昵称"
            maxlength="20"
            v-model="playerNickname"
          />
        </view>

        <view class="input-group">
          <text class="input-label">邀请码</text>
          <input
            class="input-field code-input"
            placeholder="输入6位邀请码"
            maxlength="6"
            v-model="joinCode"
            @input="onCodeInput"
          />
        </view>

        <view class="modal-actions">
          <button class="btn-cancel" @tap="hideModal">取消</button>
          <button class="btn-confirm" @tap="confirmJoin">加入</button>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
import localDataService from '@/utils/localDataService.js'

export default {
  data() {
    return {
      showModal: false,
      joinCode: '',
      playerNickname: '',
      recentRooms: []
    };
  },

  onLoad() {
    this.setupListeners();
  },

  onShow() {
    this.loadRecentRooms();
  },

  onUnload() {
    localDataService.off('roomJoined');
    localDataService.off('roomCreated');
    localDataService.off('error');
  },

  methods: {
    setupListeners() {
      localDataService.on('roomJoined', (data) => {
        uni.setStorageSync('currentRoom', data.room);
        this.saveRecentRoom(data.room);
        uni.navigateTo({ url: '/pages/room/room' });
      });

      localDataService.on('roomCreated', (data) => {
        uni.setStorageSync('currentRoom', data.room);
        this.saveRecentRoom(data.room);
        uni.navigateTo({ url: '/pages/room/room' });
      });

      localDataService.on('error', (data) => {
        uni.showToast({ title: data.message, icon: 'none' });
      });
    },

    loadRecentRooms() {
      const recentRooms = uni.getStorageSync('recentRooms') || [];
      this.recentRooms = recentRooms;
    },

    saveRecentRoom(room) {
      let recentRooms = uni.getStorageSync('recentRooms') || [];
      recentRooms = recentRooms.filter(r => r.inviteCode !== room.inviteCode);
      recentRooms.unshift(room);
      if (recentRooms.length > 5) {
        recentRooms = recentRooms.slice(0, 5);
      }
      uni.setStorageSync('recentRooms', recentRooms);
      this.recentRooms = recentRooms;
    },

    createRoom() {
      uni.navigateTo({
        url: '/pages/room/create/create'
      });
    },

    showJoinDialog() {
      this.showModal = true;
      this.joinCode = '';
      this.playerNickname = '';
    },

    hideModal() {
      this.showModal = false;
      this.joinCode = '';
      this.playerNickname = '';
    },

    onCodeInput(e) {
      this.joinCode = e.detail.value.toUpperCase();
    },

    confirmJoin() {
      const code = this.joinCode;
      const nickname = this.playerNickname.trim();

      if (!code || code.length !== 6) {
        uni.showToast({ title: '请输入6位邀请码', icon: 'none' });
        return;
      }

      if (!nickname) {
        uni.showToast({ title: '请输入你的昵称', icon: 'none' });
        return;
      }

      uni.showLoading({ title: '加入中...' });

      localDataService.joinRoom({
        inviteCode: code,
        playerName: nickname
      });
    },

    joinRoomById(e) {
      const room = e.currentTarget.dataset.room;
      uni.setStorageSync('currentRoom', room);
      uni.navigateTo({ url: '/pages/room/room' });
    }
  }
};
</script>

<style scoped>
.container {
  min-height: 100vh;
  background: linear-gradient(180deg, #f8f9ff 0%, #f5f5f5 100%);
  padding-bottom: 40rpx;
}

/* 头部 */
.header {
  padding: 80rpx 40rpx 60rpx;
  text-align: center;
}

.title {
  display: block;
  font-size: 64rpx;
  font-weight: bold;
  margin-bottom: 15rpx;
}

.subtitle {
  display: block;
  font-size: 28rpx;
  color: #999;
}

/* 操作按钮 */
.action-section {
  padding: 0 40rpx;
  margin-bottom: 50rpx;
}

.btn-primary,
.btn-secondary {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100rpx;
  border-radius: 20rpx;
  font-size: 32rpx;
  font-weight: bold;
  border: none;
  margin-bottom: 20rpx;
}

.btn-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  box-shadow: 0 8rpx 20rpx rgba(102, 126, 234, 0.3);
}

.btn-secondary {
  background: #fff;
  color: #667eea;
  border: 2rpx solid #667eea;
  box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.05);
}

.btn-icon {
  font-size: 36rpx;
  margin-right: 10rpx;
}

.btn-text {
  font-size: 32rpx;
}

/* 最近房间 */
.recent-section {
  padding: 0 40rpx;
  margin-bottom: 50rpx;
}

.section-title {
  display: block;
  font-size: 28rpx;
  font-weight: bold;
  color: #333;
  margin-bottom: 20rpx;
}

.room-list {
  background: #fff;
  border-radius: 20rpx;
  overflow: hidden;
  box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.05);
}

.room-item {
  display: flex;
  align-items: center;
  padding: 30rpx;
  border-bottom: 1rpx solid #f0f0f0;
}

.room-item:last-child {
  border-bottom: none;
}

.room-icon {
  font-size: 36rpx;
  margin-right: 20rpx;
}

.room-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.room-name {
  font-size: 30rpx;
  font-weight: 500;
  color: #333;
}

.room-code {
  font-size: 24rpx;
  color: #999;
}

.room-arrow {
  font-size: 28rpx;
  color: #ccc;
}

/* 使用说明 */
.tips-section {
  padding: 0 40rpx;
}

.tips-title {
  display: block;
  font-size: 28rpx;
  font-weight: bold;
  color: #333;
  margin-bottom: 20rpx;
}

.tips-list {
  background: #fff;
  border-radius: 20rpx;
  padding: 30rpx;
  box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.05);
}

.tip-item {
  display: flex;
  align-items: center;
  margin-bottom: 25rpx;
}

.tip-item:last-child {
  margin-bottom: 0;
}

.tip-number {
  width: 50rpx;
  height: 50rpx;
  border-radius: 50%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  font-size: 24rpx;
  font-weight: bold;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 20rpx;
  flex-shrink: 0;
}

.tip-text {
  font-size: 26rpx;
  color: #666;
  line-height: 40rpx;
}

/* 弹窗 */
.modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 1000;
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
  width: 85%;
  max-width: 500rpx;
  background: #fff;
  border-radius: 24rpx;
  padding: 40rpx;
  box-shadow: 0 10rpx 40rpx rgba(0, 0, 0, 0.2);
}

.modal-title {
  display: block;
  font-size: 36rpx;
  font-weight: bold;
  text-align: center;
  color: #333;
  margin-bottom: 40rpx;
}

.input-group {
  margin-bottom: 25rpx;
}

.input-label {
  display: block;
  font-size: 26rpx;
  color: #666;
  margin-bottom: 12rpx;
}

.input-field {
  width: 100%;
  height: 80rpx;
  border: 2rpx solid #e5e5e5;
  border-radius: 12rpx;
  padding: 0 20rpx;
  font-size: 28rpx;
  box-sizing: border-box;
  background: #f8f9ff;
}

.input-field:focus {
  border-color: #667eea;
  background: #fff;
}

.code-input {
  font-size: 36rpx;
  text-align: center;
  letter-spacing: 8rpx;
  font-weight: bold;
}

.modal-actions {
  display: flex;
  gap: 20rpx;
  margin-top: 30rpx;
}

.modal-actions button {
  flex: 1;
  height: 80rpx;
  border-radius: 40rpx;
  font-size: 28rpx;
  font-weight: bold;
  border: none;
}

.btn-cancel {
  background: #f5f5f5;
  color: #666;
}

.btn-confirm {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
}
</style>
