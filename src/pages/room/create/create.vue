<template>
  <view class="container">
    <!-- 头部 -->
    <view class="header">
      <view class="back-btn" @tap="goBack">
        <text class="back-icon">←</text>
      </view>
      <text class="title">创建房间</text>
    </view>

    <!-- 表单 -->
    <view class="form-section">
      <view class="form-group">
        <text class="label">🏠 房间名称</text>
        <input
          class="input-field"
          placeholder="给房间起个名字吧"
          v-model="roomName"
          maxlength="30"
        />
      </view>

      <view class="form-group">
        <text class="label">👤 你的昵称</text>
        <input
          class="input-field"
          placeholder="输入在房间中的昵称"
          v-model="playerName"
          maxlength="20"
        />
      </view>

      <view class="form-group">
        <text class="label">👥 玩家人数</text>
        <view class="counter-wrapper">
          <button class="counter-btn" @tap="decreasePlayers">−</button>
          <text class="counter-value">{{ playerCount }}</text>
          <button class="counter-btn" @tap="increasePlayers">+</button>
        </view>
      </view>

      <view class="form-group">
        <text class="label">💰 初始资金（可选）</text>
        <input
          class="input-field"
          type="digit"
          placeholder="每个人初始多少钱"
          v-model="initialFund"
        />
      </view>
    </view>

    <!-- 创建按钮 -->
    <view class="action-section">
      <button class="btn-create" @tap="createRoom" :disabled="isCreating">
        <text v-if="isCreating">创建中...</text>
        <text v-else class="btn-content">
          <text class="btn-icon">🎉</text>
          <text>创建房间</text>
        </text>
      </button>
    </view>

    <!-- 提示信息 -->
    <view class="tips-box">
      <text class="tips-icon">💡</text>
      <text class="tips-text">创建后会生成6位邀请码，分享给朋友即可加入</text>
    </view>
  </view>
</template>

<script>
import localDataService from '@/utils/localDataService.js'

export default {
  data() {
    return {
      roomName: '',
      playerName: '',
      playerCount: 2,
      initialFund: '',
      isCreating: false
    }
  },

  onLoad() {
    this.setupListeners();
  },

  onUnload() {
    localDataService.off('roomCreated');
    localDataService.off('error');
  },

  methods: {
    setupListeners() {
      localDataService.on('roomCreated', (data) => {
        this.isCreating = false;
        uni.hideLoading();
        uni.setStorageSync('currentRoom', data.room);
        uni.navigateTo({ url: '/pages/room/room' });
      });

      localDataService.on('error', (data) => {
        this.isCreating = false;
        uni.hideLoading();
        uni.showToast({ title: data.message, icon: 'none' });
      });
    },

    goBack() {
      uni.navigateBack();
    },

    increasePlayers() {
      if (this.playerCount < 20) {
        this.playerCount++;
      }
    },

    decreasePlayers() {
      if (this.playerCount > 2) {
        this.playerCount--;
      }
    },

    createRoom() {
      const roomName = this.roomName.trim();
      const playerName = this.playerName.trim();
      const playerCount = parseInt(this.playerCount);
      const initialFund = parseFloat(this.initialFund);

      if (!roomName) {
        uni.showToast({ title: '请输入房间名称', icon: 'none' });
        return;
      }

      if (!playerName) {
        uni.showToast({ title: '请输入你的昵称', icon: 'none' });
        return;
      }

      if (playerCount < 2) {
        uni.showToast({ title: '至少需要2人', icon: 'none' });
        return;
      }

      this.isCreating = true;
      uni.showLoading({ title: '创建中...' });

      localDataService.createRoom({
        name: roomName,
        playerName: playerName,
        playerCount: playerCount,
        initialFund: isNaN(initialFund) ? 0 : initialFund
      });
    }
  }
}
</script>

<style scoped>
.container {
  min-height: 100vh;
  background: #f5f5f5;
  padding-bottom: 40rpx;
}

/* 头部 */
.header {
  position: relative;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: 50rpx 30rpx 30rpx;
}

.back-btn {
  position: absolute;
  left: 20rpx;
  top: 50rpx;
  width: 60rpx;
  height: 60rpx;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.2);
  display: flex;
  align-items: center;
  justify-content: center;
}

.back-icon {
  font-size: 32rpx;
  color: #fff;
  font-weight: bold;
}

.title {
  display: block;
  font-size: 36rpx;
  font-weight: bold;
  color: #fff;
  text-align: center;
}

/* 表单 */
.form-section {
  padding: 40rpx;
}

.form-group {
  background: #fff;
  border-radius: 16rpx;
  padding: 30rpx;
  margin-bottom: 20rpx;
  box-shadow: 0 2rpx 10rpx rgba(0, 0, 0, 0.05);
}

.label {
  display: block;
  font-size: 28rpx;
  color: #333;
  font-weight: 500;
  margin-bottom: 20rpx;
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

.counter-wrapper {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 60rpx;
}

.counter-btn {
  width: 70rpx;
  height: 70rpx;
  border-radius: 50%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  font-size: 36rpx;
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
}

.counter-value {
  font-size: 48rpx;
  font-weight: bold;
  color: #667eea;
  min-width: 60rpx;
  text-align: center;
}

/* 操作区域 */
.action-section {
  padding: 0 40rpx;
}

.btn-create {
  width: 100%;
  height: 90rpx;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  border: none;
  border-radius: 45rpx;
  font-size: 32rpx;
  font-weight: bold;
  box-shadow: 0 8rpx 20rpx rgba(102, 126, 234, 0.3);
}

.btn-create[disabled] {
  opacity: 0.7;
}

.btn-content {
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-icon {
  font-size: 32rpx;
  margin-right: 10rpx;
}

/* 提示信息 */
.tips-box {
  margin: 40rpx;
  background: #fffbe6;
  border: 1rpx solid #ffe58f;
  border-radius: 12rpx;
  padding: 25rpx;
  display: flex;
  align-items: center;
}

.tips-icon {
  font-size: 32rpx;
  margin-right: 15rpx;
}

.tips-text {
  flex: 1;
  font-size: 24rpx;
  color: #ad8b00;
  line-height: 40rpx;
}
</style>
