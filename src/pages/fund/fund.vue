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
import socketService from '@/utils/socket.js'

export default {
  data() {
    return {
      currentFund: 0,
      fundHistory: [],
      currentRoom: null
    }
  },

  onLoad() {
    this.loadFundData();
    this.setupSocketListeners();
  },

  onUnload() {
    if (this.fundUpdatedHandler) {
      socketService.off('fundUpdated', this.fundUpdatedHandler);
    }
  },

  methods: {
    loadFundData() {
      const room = uni.getStorageSync('currentRoom');

      // Add validation that currentRoom exists in storage
      if (!room || !room.id) {
        uni.showToast({
          title: '房间信息无效',
          icon: 'none'
        });
        setTimeout(() => {
          uni.navigateBack();
        }, 1500);
        return;
      }

      this.currentRoom = room;

      if (room.fund) {
        this.currentFund = room.fund.current || 0;
        this.fundHistory = room.fund.history || [];
      }
    },

    setupSocketListeners() {
      // Store listener callback for proper cleanup
      this.fundUpdatedHandler = (data) => {
        if (data.fund) {
          this.currentFund = data.fund.current || 0;
          this.fundHistory = data.fund.history || [];
        }
      };
      socketService.on('fundUpdated', this.fundUpdatedHandler);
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

            // Add validation for parseFloat result (NaN check)
            if (isNaN(amount)) {
              uni.showToast({ title: '请输入有效金额', icon: 'none' });
              return;
            }

            // Add validation for amount ranges
            if (amount <= 0) {
              uni.showToast({ title: '金额必须大于0', icon: 'none' });
              return;
            }

            this.updateFund(amount);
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

            // Add validation for parseFloat result (NaN check)
            if (isNaN(amount)) {
              uni.showToast({ title: '请输入有效金额', icon: 'none' });
              return;
            }

            // Add validation for amount ranges
            if (amount <= 0) {
              uni.showToast({ title: '金额必须大于0', icon: 'none' });
              return;
            }

            this.updateFund(-amount);
          }
        }
      });
    },

    updateFund(amount) {
      // Add proper validation for parseFloat results (NaN check)
      if (isNaN(amount) || amount === 0) {
        uni.showToast({ title: '请输入有效金额', icon: 'none' });
        return;
      }

      // Add validation for amount ranges
      const newFund = this.currentFund + amount;
      if (newFund < 0) {
        uni.showToast({ title: '资金不足', icon: 'none' });
        return;
      }

      // Update local state
      this.currentFund = newFund;

      // Add record
      const record = {
        id: Date.now(),
        description: amount > 0 ? '资金增加' : '资金减少',
        amount: amount,
        time: new Date().toLocaleString()
      };
      this.fundHistory = [record, ...this.fundHistory];

      // Send update via socket for real-time sync
      if (this.currentRoom && this.currentRoom.id) {
        socketService.send({
          type: 'updateFund',
          roomId: this.currentRoom.id,
          amount: amount,
          currentFund: newFund,
          record: record
        });
      }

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
