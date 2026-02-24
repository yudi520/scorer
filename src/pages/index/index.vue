<template>
  <view class="container">
    <view class="header">
      <text class="title">计分器</text>
      <text class="subtitle">轻松管理房间账目</text>
    </view>

    <view class="action-section">
      <button class="btn-primary" @tap="createRoom">创建房间</button>
      <button class="btn-secondary" @tap="showJoinDialog">加入房间</button>
    </view>

    <view class="recent-section" v-if="recentRooms.length > 0">
      <text class="section-title">最近加入的房间</text>
      <view class="room-list">
        <view
          class="room-item"
          v-for="item in recentRooms"
          :key="item.inviteCode"
          @tap="joinRoomById"
          :data-room="item"
        >
          <view class="room-info">
            <text class="room-name">{{ item.name }}</text>
            <text class="room-code">邀请码: {{ item.inviteCode }}</text>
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

    <view class="modal" v-if="showModal">
      <view class="modal-mask" @tap="hideModal"></view>
      <view class="modal-content">
        <text class="modal-title">加入房间</text>
        <input
          class="input-field"
          placeholder="请输入您的昵称"
          maxlength="20"
          @input="onNicknameInput"
          :value="playerNickname"
        />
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

    onNicknameInput(e) {
      this.playerNickname = e.detail.value;
    },

    onCodeInput(e) {
      this.joinCode = e.detail.value.toUpperCase();
    },

    confirmJoin() {
      const code = this.joinCode;
      const nickname = this.playerNickname;

      if (!code || code.length !== 6) {
        uni.showToast({ title: '请输入6位邀请码', icon: 'none' });
        return;
      }

      if (!nickname || nickname.trim() === '') {
        uni.showToast({ title: '请输入您的昵称', icon: 'none' });
        return;
      }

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
.header {
  text-align: center;
  padding: 60rpx 0;
}

.title {
  display: block;
  font-size: 60rpx;
  font-weight: bold;
  color: #1890ff;
  margin-bottom: 20rpx;
}

.subtitle {
  display: block;
  font-size: 28rpx;
  color: #999;
}

.action-section {
  padding: 0 40rpx;
  margin-bottom: 60rpx;
}

.btn-primary {
  background-color: #1890ff;
  color: #fff;
  border-radius: 50rpx;
  padding: 25rpx 0;
  font-size: 34rpx;
  margin-bottom: 30rpx;
  border: none;
}

.btn-secondary {
  background-color: #fff;
  color: #1890ff;
  border: 2rpx solid #1890ff;
  border-radius: 50rpx;
  padding: 25rpx 0;
  font-size: 34rpx;
}

.section-title {
  display: block;
  font-size: 30rpx;
  color: #666;
  margin-bottom: 20rpx;
  padding-left: 20rpx;
}

.recent-section {
  padding: 0 30rpx;
  margin-bottom: 60rpx;
}

.room-list {
  background-color: #fff;
  border-radius: 16rpx;
  overflow: hidden;
}

.room-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 30rpx;
  border-bottom: 1rpx solid #f0f0f0;
}

.room-item:last-child {
  border-bottom: none;
}

.room-name {
  font-size: 30rpx;
  color: #333;
  font-weight: 500;
}

.room-code {
  font-size: 26rpx;
  color: #999;
}

.tips-section {
  padding: 30rpx;
  background-color: #f0f7ff;
  border-radius: 16rpx;
  margin: 0 30rpx;
}

.tips-title {
  display: block;
  font-size: 28rpx;
  color: #1890ff;
  font-weight: bold;
  margin-bottom: 20rpx;
}

.tips-item {
  display: block;
  font-size: 26rpx;
  color: #666;
  line-height: 40rpx;
}

.modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 100;
}

.modal-mask {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.5);
}

.modal-content {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background-color: #fff;
  border-radius: 20rpx;
  padding: 40rpx;
  width: 80%;
}

.modal-title {
  display: block;
  font-size: 34rpx;
  font-weight: bold;
  text-align: center;
  margin-bottom: 30rpx;
}

.modal-actions {
  display: flex;
  justify-content: space-between;
  margin-top: 30rpx;
}

.btn-cancel,
.btn-confirm {
  flex: 1;
  padding: 20rpx 0;
  font-size: 30rpx;
  border-radius: 40rpx;
}

.btn-cancel {
  background-color: #f5f5f5;
  color: #666;
  margin-right: 20rpx;
}

.btn-confirm {
  background-color: #1890ff;
  color: #fff;
  margin-left: 20rpx;
}

.input-field {
  width: 100%;
  padding: 20rpx;
  border: 1rpx solid #ddd;
  border-radius: 8rpx;
  font-size: 32rpx;
  text-align: center;
  letter-spacing: 4rpx;
}
</style>
