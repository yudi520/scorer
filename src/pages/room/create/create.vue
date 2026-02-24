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
        <text class="label">玩家昵称</text>
        <input
          class="input"
          placeholder="请输入您的昵称"
          :value="playerName"
          @input="onPlayerNameInput"
          maxlength="20"
        />
      </view>
    </view>

    <button class="btn-create" @tap="createRoom">创建房间</button>
  </view>
</template>

<script>
import localDataService from '@/utils/localDataService.js'

export default {
  data() {
    return {
      roomName: '',
      playerName: ''
    }
  },

  methods: {
    onRoomNameInput(e) {
      this.roomName = e.detail.value;
    },

    onPlayerNameInput(e) {
      this.playerName = e.detail.value;
    },

    createRoom() {
      const { roomName, playerName } = this;

      if (!roomName) {
        uni.showToast({ title: '请输入房间名称', icon: 'none' });
        return;
      }

      if (!playerName) {
        uni.showToast({ title: '请输入您的昵称', icon: 'none' });
        return;
      }

      localDataService.createRoom({
        name: roomName,
        playerName: playerName
      });

      uni.showLoading({ title: '创建中...' });
    }
  },

  onLoad() {
    this.roomCreatedHandler = (data) => {
      uni.hideLoading();

      if (!data.room || !data.room.id) {
        uni.showToast({ title: '房间数据无效', icon: 'none' });
        return;
      }

      uni.setStorageSync('currentRoom', data.room);

      uni.redirectTo({
        url: `/pages/room/room?id=${data.room.id}`,
        success: () => {
          uni.showToast({ title: '房间创建成功', icon: 'success' });
        },
        fail: () => {
          uni.showToast({ title: '页面跳转失败', icon: 'none' });
        }
      });
    };

    this.errorHandler = (data) => {
      uni.hideLoading();
      uni.showToast({ title: data.message || '创建失败', icon: 'none' });
    };

    localDataService.on('roomCreated', this.roomCreatedHandler);
    localDataService.on('error', this.errorHandler);
  },

  onUnload() {
    localDataService.off('roomCreated', this.roomCreatedHandler);
    localDataService.off('error', this.errorHandler);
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
