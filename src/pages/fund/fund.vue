<template>
  <view class="container">
    <view class="fund-info">
      <text class="label">资金池总额</text>
      <text class="amount">¥{{ poolAmount.toFixed(2) }}</text>
    </view>

    <view class="action-buttons">
      <button class="btn-add" @tap="showAddDialog">存入资金</button>
      <button class="btn-subtract" @tap="showSubtractDialog">取出资金</button>
    </view>

    <view class="history-section">
      <text class="section-title">操作记录</text>
      <view class="history-list">
        <view
          class="history-item"
          v-for="op in operations"
          :key="op.id"
        >
          <view class="record-info">
            <text class="record-desc">{{ op.description || '无备注' }}</text>
            <text class="record-time">{{ formatTime(op.timestamp) }}</text>
          </view>
          <text
            class="record-amount"
            :class="{ positive: op.amount > 0, negative: op.amount < 0 }"
          >
            {{ op.amount > 0 ? '+' : '' }}{{ op.amount.toFixed(2) }}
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
      poolAmount: 0,
      operations: [],
      currentRoom: null,
      playerName: '',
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

      // 获取玩家名称
      this.playerName = this.currentRoom.players && this.currentRoom.players[0]
        ? this.currentRoom.players[0].name
        : '玩家';

      // 加载共享资金池数据
      this.poolAmount = this.currentRoom.poolAmount || 0;
      this.operations = (this.currentRoom.operations || []).slice().reverse();
    },

    setupListeners() {
      this.fundAddedHandler = (data) => {
        if (data.poolAmount !== undefined) {
          this.poolAmount = data.poolAmount;
          this.operations.unshift(data.operation);
          uni.showToast({ title: '已存入资金池', icon: 'success' });
        }
      };
      localDataService.on('fundAdded', this.fundAddedHandler);

      this.fundSubtractedHandler = (data) => {
        if (data.poolAmount !== undefined) {
          this.poolAmount = data.poolAmount;
          this.operations.unshift(data.operation);
          uni.showToast({ title: '已从资金池取出', icon: 'success' });
        }
      };
      localDataService.on('fundSubtracted', this.fundSubtractedHandler);
    },

    formatTime(timestamp) {
      if (!timestamp) return '';
      const date = new Date(timestamp);
      return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    },

    showAddDialog() {
      uni.showModal({
        title: '存入资金',
        content: '请输入存入金额',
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
        title: '取出资金',
        content: '请输入取出金额',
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
        playerName: this.playerName,
        amount: amount,
        description: '存入资金'
      });
    },

    subtractFund(amount) {
      if (isNaN(amount) || amount === 0) {
        uni.showToast({ title: '请输入有效金额', icon: 'none' });
        return;
      }

      localDataService.subtractFund({
        roomId: this.currentRoom.id,
        playerName: this.playerName,
        amount: amount,
        description: '取出资金'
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
