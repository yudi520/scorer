<template>
  <view class="container">
    <!-- 房间头部 -->
    <view class="room-header">
      <text class="room-name">{{ room.name || '未命名房间' }}</text>
      <view class="room-code-box">
        <text class="room-code-label">邀请码</text>
        <text class="room-code-value">{{ room.inviteCode || '------' }}</text>
      </view>
      <text class="room-players">{{ room.players ? room.players.length : 0 }} 位玩家</text>
    </view>

    <!-- 标签页 -->
    <view class="tabs">
      <view
        class="tab-item"
        :class="{ active: currentTab === 'fund' }"
        @tap="switchTab"
        data-tab="fund"
      >
        <text class="tab-icon">💰</text>
        <text class="tab-label">资金</text>
      </view>
      <view
        class="tab-item"
        :class="{ active: currentTab === 'tea' }"
        @tap="switchTab"
        data-tab="tea"
      >
        <text class="tab-icon">🍵</text>
        <text class="tab-label">茶水</text>
      </view>
      <view
        class="tab-item"
        :class="{ active: currentTab === 'settle' }"
        @tap="switchTab"
        data-tab="settle"
      >
        <text class="tab-icon">📊</text>
        <text class="tab-label">结算</text>
      </view>
      <view
        class="tab-item"
        :class="{ active: currentTab === 'players' }"
        @tap="switchTab"
        data-tab="players"
      >
        <text class="tab-icon">👥</text>
        <text class="tab-label">玩家</text>
      </view>
    </view>

    <!-- 标签页内容 -->
    <view class="tab-content">
      <!-- 资金页面 -->
      <view v-if="currentTab === 'fund'" class="fund-content">
        <view class="fund-card">
          <text class="fund-label">当前资金</text>
          <text class="fund-amount">¥{{ totalFund.toFixed(2) }}</text>
        </view>
        <view class="action-buttons">
          <button class="btn-add" @tap="showAddFund">
            <text class="btn-icon">➕</text>
            <text>增加</text>
          </button>
          <button class="btn-subtract" @tap="showSubtractFund">
            <text class="btn-icon">➖</text>
            <text>减少</text>
          </button>
        </view>
        <view class="history-section">
          <text class="history-title">资金记录</text>
          <view class="history-list" v-if="fundRecords.length > 0">
            <view class="history-item" v-for="(record, index) in fundRecords" :key="index">
              <view class="record-left">
                <text class="record-desc">{{ record.description }}</text>
                <text class="record-player">{{ record.playerName }}</text>
              </view>
              <text class="record-amount" :class="record.amount >= 0 ? 'positive' : 'negative'">
                {{ record.amount >= 0 ? '+' : '' }}{{ record.amount }}
              </text>
            </view>
          </view>
          <view class="empty-state" v-else>
            <text class="empty-text">暂无资金记录</text>
          </view>
        </view>
      </view>

      <!-- 茶水页面 -->
      <view v-if="currentTab === 'tea'" class="tea-content">
        <view class="tea-card">
          <text class="tea-label">茶水费用</text>
          <text class="tea-amount">¥{{ totalTea.toFixed(2) }}</text>
        </view>
        <button class="btn-add-tea" @tap="showAddTea">
          <text class="btn-icon">➕</text>
          <text>添加茶水费</text>
        </button>
        <view class="history-section">
          <text class="history-title">茶水记录</text>
          <view class="history-list" v-if="teaRecords.length > 0">
            <view class="history-item" v-for="(record, index) in teaRecords" :key="index">
              <view class="record-left">
                <text class="record-desc">{{ record.description }}</text>
                <text class="record-player">{{ record.playerName }}</text>
              </view>
              <text class="record-amount tea-amount">¥{{ record.amount }}</text>
            </view>
          </view>
          <view class="empty-state" v-else>
            <text class="empty-text">暂无茶水记录</text>
          </view>
        </view>
      </view>

      <!-- 结算页面 -->
      <view v-if="currentTab === 'settle'" class="settle-content">
        <view class="settle-summary">
          <view class="summary-item">
            <text class="summary-label">总支出</text>
            <text class="summary-value">¥{{ totalExpense.toFixed(2) }}</text>
          </view>
          <view class="summary-item">
            <text class="summary-label">人均</text>
            <text class="summary-value">¥{{ perPerson.toFixed(2) }}</text>
          </view>
        </view>
        <button class="btn-calculate" @tap="calculateSettlement">
          <text class="btn-icon">🧮</text>
          <text>计算结算</text>
        </button>
        <view class="settle-result" v-if="settlementResult.length > 0">
          <text class="result-title">结算结果</text>
          <view class="result-list">
            <view class="result-item" v-for="(item, index) in settlementResult" :key="index">
              <text class="result-player">{{ item.playerName }}</text>
              <view class="result-right">
                <text class="result-amount" :class="item.amount >= 0 ? 'positive' : 'negative'">
                  {{ item.amount >= 0 ? '+' : '' }}¥{{ item.amount.toFixed(2) }}
                </text>
                <text class="result-status">{{ item.status }}</text>
              </view>
            </view>
          </view>
        </view>
        <view class="empty-state" v-else>
          <text class="empty-text">点击上方按钮计算结算</text>
        </view>
      </view>

      <!-- 玩家页面 -->
      <view v-if="currentTab === 'players'" class="players-content">
        <view class="player-list" v-if="room.players && room.players.length > 0">
          <view class="player-item" v-for="(player, index) in room.players" :key="index">
            <view class="player-avatar">
              <text class="avatar-text">{{ player.name.charAt(0) }}</text>
            </view>
            <view class="player-info">
              <text class="player-name">{{ player.name }}</text>
              <text class="player-role">{{ player.isCreator ? '房主' : '玩家' }}</text>
            </view>
          </view>
        </view>
        <view class="empty-state" v-else>
          <text class="empty-text">暂无玩家</text>
        </view>
        <button class="btn-add-player" @tap="showAddPlayer">
          <text class="btn-icon">➕</text>
          <text>添加玩家</text>
        </button>
      </view>
    </view>

    <!-- 添加资金弹窗 -->
    <view class="modal" v-if="showFundModal" @tap="hideFundModal">
      <view class="modal-content" @tap.stop>
        <text class="modal-title">{{ fundModalTitle }}</text>
        <input
          class="modal-input"
          type="digit"
          :placeholder="fundModalPlaceholder"
          v-model="fundAmount"
        />
        <input
          class="modal-input"
          placeholder="备注说明（选填）"
          v-model="fundDescription"
          maxlength="50"
        />
        <view class="modal-actions">
          <button class="btn-cancel" @tap="hideFundModal">取消</button>
          <button class="btn-confirm" @tap="confirmFund">确定</button>
        </view>
      </view>
    </view>

    <!-- 添加茶水费弹窗 -->
    <view class="modal" v-if="showTeaModal" @tap="hideTeaModal">
      <view class="modal-content" @tap.stop>
        <text class="modal-title">添加茶水费</text>
        <input
          class="modal-input"
          type="digit"
          placeholder="请输入金额"
          v-model="teaAmount"
        />
        <input
          class="modal-input"
          placeholder="备注说明（选填）"
          v-model="teaDescription"
          maxlength="50"
        />
        <view class="modal-actions">
          <button class="btn-cancel" @tap="hideTeaModal">取消</button>
          <button class="btn-confirm" @tap="confirmTea">确定</button>
        </view>
      </view>
    </view>

    <!-- 添加玩家弹窗 -->
    <view class="modal" v-if="showPlayerModal" @tap="hidePlayerModal">
      <view class="modal-content" @tap.stop>
        <text class="modal-title">添加玩家</text>
        <input
          class="modal-input"
          placeholder="请输入玩家昵称"
          v-model="newPlayerName"
          maxlength="20"
        />
        <view class="modal-actions">
          <button class="btn-cancel" @tap="hidePlayerModal">取消</button>
          <button class="btn-confirm" @tap="confirmAddPlayer">确定</button>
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
      room: {},
      currentTab: 'fund',
      fundRecords: [],
      teaRecords: [],
      settlementResult: [],
      totalFund: 0,
      totalTea: 0,
      totalExpense: 0,
      perPerson: 0,

      // 弹窗状态
      showFundModal: false,
      showTeaModal: false,
      showPlayerModal: false,
      fundModalTitle: '增加资金',
      fundModalPlaceholder: '请输入金额',
      fundAmount: '',
      fundDescription: '',
      teaAmount: '',
      teaDescription: '',
      newPlayerName: '',
      isAddingFund: true
    }
  },

  onLoad() {
    this.loadRoomData();
    this.setupListeners();
  },

  onUnload() {
    localDataService.off('fundAdded');
    localDataService.off('fundSubtracted');
    localDataService.off('teaFeeAdded');
    localDataService.off('settlementCalculated');
  },

  methods: {
    loadRoomData() {
      const room = localDataService.getCurrentRoom();

      if (!room || !room.id) {
        const storageRoom = uni.getStorageSync('currentRoom');
        if (!storageRoom || !storageRoom.id) {
          uni.showToast({
            title: '房间信息无效',
            icon: 'none'
          });
          setTimeout(() => {
            uni.redirectTo({
              url: '/pages/index/index'
            });
          }, 1500);
          return;
        }
        this.room = storageRoom;
      } else {
        this.room = room;
      }

      // 加载记录
      this.loadRecords();
    },

    loadRecords() {
      const room = this.room;

      // 加载资金记录
      this.fundRecords = room.fundRecords || [];
      this.totalFund = this.fundRecords.reduce((sum, r) => sum + r.amount, 0);

      // 加载茶水记录
      this.teaRecords = room.teaRecords || [];
      this.totalTea = this.teaRecords.reduce((sum, r) => sum + r.amount, 0);

      // 计算总支出
      this.totalExpense = this.totalFund + this.totalTea;

      // 计算人均
      const playerCount = this.room.players ? this.room.players.length : 1;
      this.perPlayer = this.totalExpense / playerCount;
    },

    setupListeners() {
      localDataService.on('fundAdded', (data) => {
        this.loadRoomData();
        this.loadRecords();
        uni.showToast({ title: '已添加', icon: 'success' });
      });

      localDataService.on('fundSubtracted', (data) => {
        this.loadRoomData();
        this.loadRecords();
        uni.showToast({ title: '已扣除', icon: 'success' });
      });

      localDataService.on('teaFeeAdded', (data) => {
        this.loadRoomData();
        this.loadRecords();
        uni.showToast({ title: '已添加', icon: 'success' });
      });

      localDataService.on('settlementCalculated', (data) => {
        this.settlementResult = data.settlement || [];
        this.loadRecords();
        uni.showToast({ title: '结算完成', icon: 'success' });
      });

      localDataService.on('playerAdded', (data) => {
        this.loadRoomData();
        this.loadRecords();
        uni.showToast({ title: '玩家已添加', icon: 'success' });
      });
    },

    switchTab(e) {
      this.currentTab = e.currentTarget.dataset.tab;
    },

    // 资金相关
    showAddFund() {
      this.isAddingFund = true;
      this.fundModalTitle = '增加资金';
      this.fundModalPlaceholder = '请输入金额';
      this.showFundModal = true;
      this.fundAmount = '';
      this.fundDescription = '';
    },

    showSubtractFund() {
      this.isAddingFund = false;
      this.fundModalTitle = '减少资金';
      this.fundModalPlaceholder = '请输入金额';
      this.showFundModal = true;
      this.fundAmount = '';
      this.fundDescription = '';
    },

    hideFundModal() {
      this.showFundModal = false;
      this.fundAmount = '';
      this.fundDescription = '';
    },

    confirmFund() {
      const amount = parseFloat(this.fundAmount);

      if (isNaN(amount) || amount <= 0) {
        uni.showToast({ title: '请输入有效金额', icon: 'none' });
        return;
      }

      const description = this.fundDescription.trim() || (this.isAddingFund ? '资金增加' : '资金减少');

      if (this.isAddingFund) {
        localDataService.addFund({
          roomId: this.room.id,
          playerName: this.room.players[0].name,
          amount: amount,
          description: description
        });
      } else {
        localDataService.subtractFund({
          roomId: this.room.id,
          playerName: this.room.players[0].name,
          amount: amount,
          description: description
        });
      }

      this.hideFundModal();
    },

    // 茶水相关
    showAddTea() {
      this.showTeaModal = true;
      this.teaAmount = '';
      this.teaDescription = '';
    },

    hideTeaModal() {
      this.showTeaModal = false;
      this.teaAmount = '';
      this.teaDescription = '';
    },

    confirmTea() {
      const amount = parseFloat(this.teaAmount);

      if (isNaN(amount) || amount <= 0) {
        uni.showToast({ title: '请输入有效金额', icon: 'none' });
        return;
      }

      const description = this.teaDescription.trim() || '茶水费';

      localDataService.addTeaFee({
        roomId: this.room.id,
        playerName: this.room.players[0].name,
        amount: amount,
        description: description
      });

      this.hideTeaModal();
    },

    // 结算相关
    calculateSettlement() {
      localDataService.calculateSettlement({
        roomId: this.room.id
      });
    },

    // 玩家相关
    showAddPlayer() {
      this.showPlayerModal = true;
      this.newPlayerName = '';
    },

    hidePlayerModal() {
      this.showPlayerModal = false;
      this.newPlayerName = '';
    },

    confirmAddPlayer() {
      const name = this.newPlayerName.trim();

      if (!name) {
        uni.showToast({ title: '请输入玩家昵称', icon: 'none' });
        return;
      }

      localDataService.addPlayer({
        roomId: this.room.id,
        playerName: name
      });

      this.hidePlayerModal();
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
  padding: 50rpx 30rpx 40rpx;
  text-align: center;
}

.room-name {
  display: block;
  font-size: 44rpx;
  font-weight: bold;
  color: #fff;
  margin-bottom: 20rpx;
}

.room-code-box {
  display: inline-flex;
  align-items: center;
  background: rgba(255, 255, 255, 0.2);
  border-radius: 30rpx;
  padding: 10rpx 25rpx;
  margin-bottom: 15rpx;
}

.room-code-label {
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.8);
  margin-right: 10rpx;
}

.room-code-value {
  font-size: 32rpx;
  font-weight: bold;
  color: #fff;
  letter-spacing: 4rpx;
}

.room-players {
  display: block;
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.8);
}

/* 标签页 */
.tabs {
  display: flex;
  background: #fff;
  padding: 0 10rpx;
  box-shadow: 0 2rpx 10rpx rgba(0, 0, 0, 0.05);
}

.tab-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 25rpx 0;
  position: relative;
}

.tab-icon {
  font-size: 36rpx;
  margin-bottom: 5rpx;
}

.tab-label {
  font-size: 24rpx;
  color: #999;
}

.tab-item.active .tab-label {
  color: #667eea;
  font-weight: bold;
}

.tab-item.active::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 50rpx;
  height: 4rpx;
  background: #667eea;
  border-radius: 2rpx;
}

/* 内容区域 */
.tab-content {
  padding: 30rpx;
}

/* 资金卡片 */
.fund-card, .tea-card {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 20rpx;
  padding: 40rpx;
  text-align: center;
  margin-bottom: 30rpx;
}

.fund-label, .tea-label {
  display: block;
  font-size: 26rpx;
  color: rgba(255, 255, 255, 0.8);
  margin-bottom: 10rpx;
}

.fund-amount, .tea-amount {
  display: block;
  font-size: 56rpx;
  font-weight: bold;
  color: #fff;
}

/* 操作按钮 */
.action-buttons {
  display: flex;
  gap: 20rpx;
  margin-bottom: 30rpx;
}

.btn-add, .btn-subtract {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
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

.btn-add-tea {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 80rpx;
  background: #ff7a45;
  color: #fff;
  border-radius: 40rpx;
  font-size: 28rpx;
  border: none;
  margin-bottom: 30rpx;
}

.btn-calculate {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 80rpx;
  background: #1890ff;
  color: #fff;
  border-radius: 40rpx;
  font-size: 28rpx;
  border: none;
  margin-bottom: 30rpx;
}

.btn-icon {
  font-size: 32rpx;
  margin-right: 10rpx;
}

.btn-add-player {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 80rpx;
  background: #1890ff;
  color: #fff;
  border-radius: 40rpx;
  font-size: 28rpx;
  border: none;
}

/* 历史记录 */
.history-section {
  background: #fff;
  border-radius: 20rpx;
  padding: 30rpx;
}

.history-title {
  display: block;
  font-size: 28rpx;
  font-weight: bold;
  color: #333;
  margin-bottom: 20rpx;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 2rpx;
}

.history-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 25rpx 0;
  border-bottom: 1rpx solid #f0f0f0;
}

.history-item:last-child {
  border-bottom: none;
}

.record-left {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.record-desc {
  font-size: 28rpx;
  color: #333;
}

.record-player {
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

.record-amount.tea-amount {
  color: #ff7a45;
}

/* 结算结果 */
.settle-summary {
  display: flex;
  background: #fff;
  border-radius: 20rpx;
  padding: 30rpx;
  margin-bottom: 30rpx;
}

.summary-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
}

.summary-label {
  font-size: 26rpx;
  color: #999;
}

.summary-value {
  font-size: 36rpx;
  font-weight: bold;
  color: #1890ff;
}

.settle-result {
  background: #fff;
  border-radius: 20rpx;
  padding: 30rpx;
}

.result-title {
  display: block;
  font-size: 28rpx;
  font-weight: bold;
  color: #333;
  margin-bottom: 20rpx;
}

.result-list {
  display: flex;
  flex-direction: column;
  gap: 2rpx;
}

.result-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 25rpx 0;
  border-bottom: 1rpx solid #f0f0f0;
}

.result-item:last-child {
  border-bottom: none;
}

.result-player {
  font-size: 28rpx;
  color: #333;
}

.result-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8rpx;
}

.result-amount {
  font-size: 32rpx;
  font-weight: bold;
}

.result-amount.positive {
  color: #52c41a;
}

.result-amount.negative {
  color: #ff4d4f;
}

.result-status {
  font-size: 24rpx;
  color: #999;
}

/* 玩家列表 */
.player-list {
  background: #fff;
  border-radius: 20rpx;
  padding: 20rpx;
  margin-bottom: 30rpx;
}

.player-item {
  display: flex;
  align-items: center;
  padding: 20rpx;
  border-bottom: 1rpx solid #f0f0f0;
}

.player-item:last-child {
  border-bottom: none;
}

.player-avatar {
  width: 80rpx;
  height: 80rpx;
  border-radius: 50%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 20rpx;
}

.avatar-text {
  font-size: 32rpx;
  font-weight: bold;
  color: #fff;
}

.player-info {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.player-name {
  font-size: 28rpx;
  color: #333;
  font-weight: 500;
}

.player-role {
  font-size: 24rpx;
  color: #999;
}

/* 空状态 */
.empty-state {
  background: #fff;
  border-radius: 20rpx;
  padding: 80rpx 40rpx;
  text-align: center;
}

.empty-text {
  font-size: 26rpx;
  color: #999;
}

/* 弹窗 */
.modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-content {
  width: 85%;
  max-width: 500rpx;
  background: #fff;
  border-radius: 20rpx;
  padding: 40rpx;
}

.modal-title {
  display: block;
  font-size: 32rpx;
  font-weight: bold;
  color: #333;
  text-align: center;
  margin-bottom: 30rpx;
}

.modal-input {
  width: 100%;
  height: 80rpx;
  border: 2rpx solid #e5e5e5;
  border-radius: 10rpx;
  padding: 0 20rpx;
  font-size: 28rpx;
  margin-bottom: 20rpx;
  box-sizing: border-box;
}

.modal-actions {
  display: flex;
  gap: 20rpx;
  margin-top: 10rpx;
}

.modal-actions button {
  flex: 1;
  height: 70rpx;
  border-radius: 35rpx;
  font-size: 28rpx;
  border: none;
}

.btn-cancel {
  background: #f5f5f5;
  color: #666;
}

.btn-confirm {
  background: #667eea;
  color: #fff;
}
</style>
