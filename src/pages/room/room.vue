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
      currentTab: 'fund',
      roomUpdatedHandler: null
    }
  },

  onLoad() {
    const room = uni.getStorageSync('currentRoom');

    // Add validation that currentRoom exists in storage
    if (!room || !room.id) {
      uni.showToast({
        title: '房间信息无效，请重新创建房间',
        icon: 'none',
        duration: 2000
      });
      setTimeout(() => {
        uni.redirectTo({
          url: '/pages/room/create/create'
        });
      }, 2000);
      return;
    }

    this.room = room;
    this.setupListeners();
  },

  setupListeners() {
    // Store listener callback reference for proper cleanup
    this.roomUpdatedHandler = (data) => {
      if (data.room) {
        this.room = data.room;
        uni.setStorageSync('currentRoom', data.room);
      }
    };
    socketService.on('roomUpdated', this.roomUpdatedHandler);
  },

  methods: {
    switchTab(e) {
      const tab = e.currentTarget.dataset.tab;
      this.currentTab = tab;
    }
  },

  onUnload() {
    if (this.roomUpdatedHandler) {
      socketService.off('roomUpdated', this.roomUpdatedHandler);
    }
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
