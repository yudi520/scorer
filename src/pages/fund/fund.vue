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
            <text class="record-time">{{ formatTime(record.timestamp) }}</text>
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
import localDataService from '@/utils/localDataService.js'

export default {
  data() {
    return {
      currentFund: 0,
      fundHistory: [],
      currentRoom: null,
      fundAddedHandler: null,
      fundSubtractedHandler: null
    }
  },

  onLoad() {
    this.loadFundData();
    this.setupListeners();
  },

  onUnload() {
    if (this.fundAddedHandler) {
      localDataService.off('fundAdded', this.fundAddedHandler);
    }
    if (this.fundSubtractedHandler) {
      localDataService.off('fundSubtracted', this.fundSubtractedHandler);
    }
  },

  methods: {
    loadFundData() {
      const room = localDataService.getCurrentRoom();
      const storageRoom = uni.getStorageSync('currentRoom');

      this.currentRoom = room || storageRoom;

      if (!this.currentRoom || !this.currentRoom.id) {
        uni.showToast({
          title: '房间信息无效',
          icon: 'none'
        });
        setTimeout(() => {
          uni.navigateBack();
        }, 1500);
        return;
      }

      this.calculateFund();
    },

    setupListeners() {
      this.fundAddedHandler = (data) => {
        if (data.fund) {
          this.fundHistory.push(data.fund);
          this.calculateFund();
          uni.showToast({ title: '资金已添加', icon: 'success' });
        }
      };
      localDataService.on('fundAdded', this.fundAddedHandler);

      this.fundSubtractedHandler = (data) => {
        if (data.fund) {
          this.fundHistory.push(data.fund);
          this.calculateFund();
          uni.showToast({ title: '资金已减少', icon: 'success' });
        }
      };
      localDataService.on('fundSubtracted', this.fundSubtractedHandler);
    },

    calculateFund() {
      const total = this.fundHistory.reduce((sum, record) => sum + record.amount, 0);
      this.currentFund = total;
    },

    formatTime(timestamp) {
      if (!timestamp) return '';
      const date = new Date(timestamp);
      return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    },

    showAddDialog() {
      uni.showModal({
        title: '增加资金',
        content: '请输入增加金额',
        editable: true,
        placeholderText: '请输入金额',
        success: (res) => {
          if (res.confirm && res.content) {
            const amount = parseFloat(res.content);

            if (isNaN(amount)) {
              uni.showToast({ title: '请输入有效金额', icon: 'none' });
              return;
            }

            if (amount <= 0) {
              uni.showToast({ title: '金额必须大于0', icon: 'none' });
              return;
            }

            this.addFund(amount);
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
            const amount = parseFloat(res.content);

            if (isNaN(amount)) {
              uni.showToast({ title: '请输入有效金额', icon: 'none' });
              return;
            }

            if (amount <= 0) {
              uni.showToast({ title: '金额必须大于0', icon: 'none' });
              return;
            }

            this.subtractFund(amount);
          }
        }
      });
    },

    addFund(amount) {
      if (isNaN(amount) || amount === 0) {
        uni.showToast({ title: '请输入有效金额', icon: 'none' });
        return;
      }

      localDataService.addFund({
        roomId: this.currentRoom.id,
        playerId: this.currentRoom.players[0]?.id || 'player-1',
        amount: amount,
        description: '资金增加'
      });
    },

    subtractFund(amount) {
      if (isNaN(amount) || amount === 0) {
        uni.showToast({ title: '请输入有效金额', icon: 'none' });
        return;
      }

      localDataService.subtractFund({
        roomId: this.currentRoom.id,
        playerId: this.currentRoom.players[0]?.id || 'player-1',
        amount: amount,
        description: '资金减少'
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
