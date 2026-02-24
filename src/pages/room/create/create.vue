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
      this.roomName = e.detail.value;
    },

    onInitialFundInput(e) {
      this.initialFund = e.detail.value;
    },

    onPlayerCountInput(e) {
      this.playerCount = e.detail.value;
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
