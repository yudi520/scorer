<template>
  <view class="page">
    <view class="container">
      <!-- 房间头部 -->
      <view class="room-header">
        <view class="header-back" @tap="goBack">
          <text class="back-icon">←</text>
        </view>
        <view class="header-content">
          <text class="room-name">{{ room.name || '未命名房间' }}</text>
          <view class="room-meta">
            <text class="player-count">👥 {{ room.players ? room.players.length : 0 }}人</text>
          </view>
        </view>
      </view>

      <!-- 邀请码卡片 -->
      <view class="invite-card">
        <text class="invite-label">房间邀请码</text>
        <text class="invite-code">{{ room.inviteCode || '------' }}</text>
        <text class="invite-hint">分享给朋友即可加入</text>
      </view>

      <!-- 标签页 -->
      <view class="tabs-wrapper">
        <scroll-view class="tabs-scroll" scroll-x>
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
        </scroll-view>
      </view>

      <!-- 内容区域 -->
      <scroll-view class="content-scroll" scroll-y>
        <!-- 资金页面 -->
        <view v-if="currentTab === 'fund'" class="page-content">
          <view class="amount-card fund-card">
            <text class="amount-icon">💰</text>
            <text class="amount-value">{{ poolAmount.toFixed(2) }}</text>
            <text class="amount-label">资金池总额（元）</text>
            <view class="amount-change" :class="poolAmount >= 0 ? 'positive' : 'negative'">
              <text>{{ poolAmount >= 0 ? '+' : '' }}{{ poolAmount.toFixed(2) }}</text>
            </view>
          </view>

          <view class="action-row">
            <button class="action-btn btn-add" @tap="showAddFund">
              <text class="btn-icon">➕</text>
              <text>存入资金</text>
            </button>
            <button class="action-btn btn-subtract" @tap="showSubtractFund">
              <text class="btn-icon">➖</text>
              <text>取出资金</text>
            </button>
          </view>

          <view class="records-section" v-if="operations.length > 0">
            <text class="records-title">资金操作记录</text>
            <view class="records-list">
              <view class="record-item" v-for="(op, index) in operations" :key="op.id">
                <view class="record-main">
                  <text class="record-desc">{{ op.description || '无备注' }}</text>
                  <text class="record-time">{{ formatTime(op.timestamp) }}</text>
                </view>
                <view class="record-side">
                  <text class="record-player">{{ op.playerName || '未知' }}</text>
                  <text class="record-amount" :class="op.amount >= 0 ? 'positive' : 'negative'">
                    {{ op.amount >= 0 ? '+' : '' }}{{ op.amount.toFixed(2) }}
                  </text>
                </view>
              </view>
            </view>
          </view>

          <view class="empty-box" v-else>
            <text class="empty-icon">💰</text>
            <text class="empty-text">还没有资金操作</text>
            <text class="empty-hint">点击上方按钮存入资金</text>
          </view>
        </view>

        <!-- 茶水页面 -->
        <view v-if="currentTab === 'tea'" class="page-content">
          <view class="amount-card tea-card">
            <text class="amount-icon">🍵</text>
            <text class="amount-value">{{ totalTea.toFixed(2) }}</text>
            <text class="amount-label">茶水费用（元）</text>
            <text class="amount-count">共 {{ teaRecords.length }} 条记录</text>
          </view>

          <button class="big-action-btn" @tap="showAddTea">
            <text class="btn-icon">➕</text>
            <text>添加茶水费</text>
          </button>

          <view class="records-section" v-if="teaRecords.length > 0">
            <text class="records-title">茶水记录</text>
            <view class="records-list">
              <view class="record-item" v-for="(record, index) in teaRecords" :key="index">
                <view class="record-main">
                  <text class="record-desc">{{ record.description || '无备注' }}</text>
                  <text class="record-time">{{ formatTime(record.timestamp) }}</text>
                </view>
                <view class="record-side">
                  <text class="record-player">{{ record.playerName || '未知' }}</text>
                  <text class="record-amount tea-amount">¥{{ record.amount }}</text>
                </view>
              </view>
            </view>
          </view>

          <view class="empty-box" v-else>
            <text class="empty-icon">🍵</text>
            <text class="empty-text">还没有茶水记录</text>
            <text class="empty-hint">添加茶水费后可参与结算</text>
          </view>
        </view>

        <!-- 结算页面 -->
        <view v-if="currentTab === 'settle'" class="page-content">
          <view class="summary-cards">
            <view class="summary-card">
              <text class="summary-icon">💵</text>
              <text class="summary-value">{{ totalExpense.toFixed(2) }}</text>
              <text class="summary-label">总支出</text>
            </view>
            <view class="summary-card">
              <text class="summary-icon">👤</text>
              <text class="summary-value">{{ perPerson.toFixed(2) }}</text>
              <text class="summary-label">人均</text>
            </view>
          </view>

          <button class="big-action-btn" @tap="calculateSettlement">
            <text class="btn-icon">🧮</text>
            <text>开始结算</text>
          </button>

          <view class="settle-result" v-if="settlementResult.length > 0">
            <text class="result-title">结算结果</text>
            <view class="result-list">
              <view
                class="result-item"
                v-for="(item, index) in settlementResult"
                :key="index"
                :class="item.netAmount >= 0 ? 'receive' : 'pay'"
              >
                <view class="result-left">
                  <view class="player-avatar">{{ item.playerName.charAt(0) }}</view>
                  <view class="player-info">
                    <text class="player-name">{{ item.playerName }}</text>
                    <text class="player-desc">
                      {{ item.netAmount >= 0 ? '应收' : '应付' }}
                    </text>
                  </view>
                </view>
                <view class="result-right">
                  <text class="result-amount">
                    {{ item.netAmount >= 0 ? '+' : '' }}{{ item.netAmount.toFixed(2) }}
                  </text>
                </view>
              </view>
            </view>
          </view>

          <view class="empty-box" v-else>
            <text class="empty-icon">📊</text>
            <text class="empty-text">点击上方按钮开始结算</text>
            <text class="empty-hint">系统会自动计算每人应付/应收金额</text>
          </view>
        </view>

        <!-- 玩家页面 -->
        <view v-if="currentTab === 'players'" class="page-content">
          <view class="players-grid" v-if="room.players && room.players.length > 0">
            <view
              class="player-card"
              v-for="(player, index) in room.players"
              :key="player.id"
            >
              <view class="player-avatar large" :class="'avatar-' + index">
                <text class="avatar-text">{{ player.name.charAt(0) }}</text>
              </view>
              <text class="player-name">{{ player.name }}</text>
              <view class="player-tags">
                <text class="tag" v-if="player.isCreator">房主</text>
                <text class="tag tag-creator" v-else>玩家{{ index + 1 }}</text>
              </view>
            </view>
          </view>

          <view class="empty-box" v-else>
            <text class="empty-icon">👥</text>
            <text class="empty-text">暂无玩家</text>
          </view>

          <button class="big-action-btn outline" @tap="showAddPlayer">
            <text class="btn-icon">➕</text>
            <text>添加玩家</text>
          </button>
        </view>
      </scroll-view>
    </view>

    <!-- 添加资金弹窗 -->
    <view class="modal" v-if="showFundModal" @tap="hideFundModal">
      <view class="modal-content" @tap.stop>
        <text class="modal-title">{{ fundModalTitle }}</text>
        <view class="amount-input-wrapper">
          <text class="currency-symbol">¥</text>
          <input
            class="amount-input"
            type="digit"
            :placeholder="fundModalPlaceholder"
            v-model="fundAmount"
          />
        </view>
        <input
          class="desc-input"
          placeholder="备注说明（选填）"
          v-model="fundDescription"
          maxlength="30"
        />
        <view class="modal-actions">
          <button class="modal-btn cancel" @tap="hideFundModal">取消</button>
          <button class="modal-btn confirm" @tap="confirmFund">确定</button>
        </view>
      </view>
    </view>

    <!-- 添加茶水费弹窗 -->
    <view class="modal" v-if="showTeaModal" @tap="hideTeaModal">
      <view class="modal-content" @tap.stop>
        <text class="modal-title">添加茶水费</text>
        <view class="amount-input-wrapper">
          <text class="currency-symbol">¥</text>
          <input
            class="amount-input"
            type="digit"
            placeholder="0.00"
            v-model="teaAmount"
          />
        </view>
        <input
          class="desc-input"
          placeholder="备注说明（选填）"
          v-model="teaDescription"
          maxlength="30"
        />
        <view class="modal-actions">
          <button class="modal-btn cancel" @tap="hideTeaModal">取消</button>
          <button class="modal-btn confirm" @tap="confirmTea">确定</button>
        </view>
      </view>
    </view>

    <!-- 添加玩家弹窗 -->
    <view class="modal" v-if="showPlayerModal" @tap="hidePlayerModal">
      <view class="modal-content" @tap.stop>
        <text class="modal-title">添加玩家</text>
        <input
          class="name-input"
          placeholder="输入玩家昵称"
          v-model="newPlayerName"
          maxlength="15"
        />
        <view class="modal-actions">
          <button class="modal-btn cancel" @tap="hidePlayerModal">取消</button>
          <button class="modal-btn confirm" @tap="confirmAddPlayer">确定</button>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
import localDataService from '@/utils/localDataService.js'
// #ifdef H5
import socketService from '@/utils/socket.js'
// #endif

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
      fundChange: 0,
      poolAmount: 0,
      operations: [],
      isWebSocketConnected: false,

      // 弹窗状态
      showFundModal: false,
      showTeaModal: false,
      showPlayerModal: false,
      fundModalTitle: '增加资金',
      fundModalPlaceholder: '0.00',
      fundAmount: '',
      fundDescription: '',
      teaAmount: '',
      teaDescription: '',
      newPlayerName: '',
      isAddingFund: true,
      playerName: ''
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
    localDataService.off('playerAdded');
  },

  methods: {
    goBack() {
      uni.navigateBack();
    },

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
      // 获取当前玩家名称
      this.playerName = this.room.players && this.room.players[0] ? this.room.players[0].name : '玩家';

      this.loadRecords();
    },

    loadRecords() {
      const room = this.room;

      // 加载共享资金池数据
      this.poolAmount = room.poolAmount || 0;
      this.operations = (room.operations || []).slice().reverse();
      this.totalFund = this.poolAmount;

      // 加载资金记录（兼容旧数据）
      this.fundRecords = (room.fundRecords || []).slice().reverse();
      this.fundChange = this.totalFund;

      // 加载茶水记录
      this.teaRecords = (room.teaRecords || []).slice().reverse();
      this.totalTea = this.teaRecords.reduce((sum, r) => sum + r.amount, 0);

      // 计算总支出和人均
      this.totalExpense = this.totalFund + this.totalTea;
      const playerCount = this.room.players ? this.room.players.length : 1;
      this.perPlayer = this.totalExpense / playerCount;
    },

    setupListeners() {
      localDataService.on('fundAdded', (data) => {
        uni.showToast({ title: '已添加', icon: 'success' });
        this.handleFundAdded(data);
      });

      localDataService.on('fundSubtracted', (data) => {
        uni.showToast({ title: '已扣除', icon: 'success' });
        this.handleFundSubtracted(data);
      });

      localDataService.on('teaFeeAdded', (data) => {
        uni.showToast({ title: '已添加', icon: 'success' });
        this.loadRoomData();
      });

      localDataService.on('settlementCalculated', (data) => {
        console.log('结算结果:', data);
        this.settlementResult = (data.settlements || data.settlement || []).map(s => ({
          playerName: s.playerName,
          netAmount: s.netAmount
        }));
        this.loadRecords();
        uni.showToast({ title: '结算完成', icon: 'success' });
      });

      localDataService.on('playerAdded', (data) => {
        uni.showToast({ title: '玩家已添加', icon: 'success' });
        this.loadRoomData();
      });

      // #ifdef H5
      // H5 模式：监听 WebSocket 事件
      socketService.on('fundAdded', (data) => {
        uni.showToast({ title: '已添加', icon: 'success' });
        this.handleFundAdded(data);
      });

      socketService.on('fundSubtracted', (data) => {
        uni.showToast({ title: '已扣除', icon: 'success' });
        this.handleFundSubtracted(data);
      });

      socketService.on('teaFeeAdded', (data) => {
        uni.showToast({ title: '已添加', icon: 'success' });
        this.loadRoomData();
      });

      socketService.on('settlementCalculated', (data) => {
        console.log('结算结果:', data);
        this.settlementResult = (data.settlements || []).map(s => ({
          playerName: s.playerName,
          netAmount: s.netAmount
        }));
        this.loadRecords();
        uni.showToast({ title: '结算完成', icon: 'success' });
      });

      socketService.on('playerAdded', (data) => {
        uni.showToast({ title: '玩家已添加', icon: 'success' });
        this.loadRoomData();
      });
      // #endif
    },

    switchTab(e) {
      this.currentTab = e.currentTarget.dataset.tab;
    },

    formatTime(timestamp) {
      const date = new Date(timestamp);
      const now = new Date();
      const diff = now - date;

      if (diff < 60000) {
        return '刚刚';
      } else if (diff < 3600000) {
        return Math.floor(diff / 60000) + '分钟前';
      } else if (diff < 86400000) {
        return Math.floor(diff / 3600000) + '小时前';
      } else {
        const month = date.getMonth() + 1;
        const day = date.getDate();
        const hour = date.getHours().toString().padStart(2, '0');
        const minute = date.getMinutes().toString().padStart(2, '0');
        return `${month}-${day} ${hour}:${minute}`;
      }
    },

    // 资金相关
    showAddFund() {
      this.isAddingFund = true;
      this.fundModalTitle = '增加资金';
      this.fundModalPlaceholder = '0.00';
      this.showFundModal = true;
      this.fundAmount = '';
      this.fundDescription = '';
    },

    showSubtractFund() {
      this.isAddingFund = false;
      this.fundModalTitle = '减少资金';
      this.fundModalPlaceholder = '0.00';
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

      const description = this.fundDescription.trim() || (this.isAddingFund ? '存入资金' : '取出资金');

      const message = {
        roomId: this.room.id,
        playerName: this.playerName,
        amount: amount,
        description: description
      };

      // #ifdef H5
      // H5 模式：通过 WebSocket 发送
      const messageType = this.isAddingFund ? 'addFund' : 'subtractFund';
      socketService.send({
        type: messageType,
        data: message
      });
      // #endif

      // #ifndef H5
      // 非 H5 模式：使用本地服务
      if (this.isAddingFund) {
        localDataService.addFund(message);
      } else {
        localDataService.subtractFund(message);
      }
      // #endif

      this.hideFundModal();
    },

    // 处理资金添加事件
    handleFundAdded(data) {
      this.poolAmount = data.poolAmount;
      this.totalFund = this.poolAmount;
      this.operations.unshift(data.operation);
    },

    // 处理资金扣除事件
    handleFundSubtracted(data) {
      this.poolAmount = data.poolAmount;
      this.totalFund = this.poolAmount;
      this.operations.unshift(data.operation);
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

      const message = {
        roomId: this.room.id,
        playerName: this.playerName,
        amount: amount,
        description: description
      };

      // #ifdef H5
      // H5 模式：通过 WebSocket 发送
      socketService.send({
        type: 'addTeaFee',
        data: message
      });
      // #endif

      // #ifndef H5
      // 非 H5 模式：使用本地服务
      localDataService.addTeaFee(message);
      // #endif

      this.hideTeaModal();
    },

    // 结算相关
    calculateSettlement() {
      const message = {
        roomId: this.room.id
      };

      // #ifdef H5
      // H5 模式：通过 WebSocket 发送
      socketService.send({
        type: 'calculateSettlement',
        data: message
      });
      // #endif

      // #ifndef H5
      // 非 H5 模式：使用本地服务
      localDataService.calculateSettlement(message);
      // #endif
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
.page {
  min-height: 100vh;
  background: #f5f5f5;
}

/* 房间头部 */
.room-header {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: 50rpx 30rpx 30rpx;
  display: flex;
  align-items: center;
}

.header-back {
  width: 60rpx;
  height: 60rpx;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.2);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 20rpx;
}

.back-icon {
  font-size: 32rpx;
  color: #fff;
  font-weight: bold;
}

.header-content {
  flex: 1;
}

.room-name {
  display: block;
  font-size: 36rpx;
  font-weight: bold;
  color: #fff;
  margin-bottom: 8rpx;
}

.room-meta {
  display: flex;
  gap: 15rpx;
}

.player-count {
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.9);
}

/* 邀请码卡片 */
.invite-card {
  background: #fff;
  border-radius: 20rpx;
  padding: 30rpx;
  margin: -10rpx 30rpx 20rpx;
  text-align: center;
  box-shadow: 0 4rpx 15rpx rgba(0, 0, 0, 0.08);
}

.invite-label {
  display: block;
  font-size: 24rpx;
  color: #999;
  margin-bottom: 10rpx;
}

.invite-code {
  display: block;
  font-size: 48rpx;
  font-weight: bold;
  color: #667eea;
  letter-spacing: 8rpx;
  margin-bottom: 8rpx;
}

.invite-hint {
  display: block;
  font-size: 22rpx;
  color: #999;
}

/* 标签页 */
.tabs-wrapper {
  background: #fff;
  box-shadow: 0 2rpx 10rpx rgba(0, 0, 0, 0.05);
}

.tabs {
  display: flex;
  padding: 0 10rpx;
}

.tab-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 25rpx 20rpx;
  position: relative;
}

.tab-icon {
  font-size: 32rpx;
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
  width: 40rpx;
  height: 4rpx;
  background: #667eea;
  border-radius: 2rpx;
}

/* 内容滚动区 */
.content-scroll {
  height: calc(100vh - 320rpx);
  padding: 20rpx;
}

.page-content {
  padding-bottom: 40rpx;
}

/* 金额卡片 */
.amount-card {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 24rpx;
  padding: 40rpx;
  text-align: center;
  margin-bottom: 20rpx;
  position: relative;
  overflow: hidden;
}

.amount-card::before {
  content: '';
  position: absolute;
  top: -50%;
  left: -50%;
  width: 200%;
  height: 200%;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 50%;
}

.amount-icon {
  display: block;
  font-size: 48rpx;
  margin-bottom: 10rpx;
  position: relative;
}

.amount-value {
  display: block;
  font-size: 64rpx;
  font-weight: bold;
  color: #fff;
  margin-bottom: 8rpx;
  position: relative;
}

.amount-label {
  display: block;
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.8);
  margin-bottom: 15rpx;
  position: relative;
}

.amount-count {
  display: block;
  font-size: 22rpx;
  color: rgba(255, 255, 255, 0.7);
  position: relative;
}

.amount-change {
  display: inline-block;
  padding: 8rpx 20rpx;
  border-radius: 20rpx;
  font-size: 24rpx;
  font-weight: bold;
}

.amount-change.positive {
  background: rgba(82, 196, 26, 0.2);
  color: #52c41a;
}

.amount-change.negative {
  background: rgba(255, 77, 79, 0.2);
  color: #ff4d4f;
}

/* 操作按钮 */
.action-row {
  display: flex;
  gap: 15rpx;
  margin-bottom: 20rpx;
}

.action-btn {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 90rpx;
  border-radius: 16rpx;
  border: none;
  font-size: 24rpx;
}

.btn-add {
  background: linear-gradient(135deg, #52c41a 0%, #73d13d 100%);
  color: #fff;
  box-shadow: 0 4rpx 15rpx rgba(82, 196, 26, 0.3);
}

.btn-subtract {
  background: linear-gradient(135deg, #ff4d4f 0%, #ff7875 100%);
  color: #fff;
  box-shadow: 0 4rpx 15rpx rgba(255, 77, 79, 0.3);
}

.action-btn .btn-icon {
  font-size: 28rpx;
  margin-bottom: 5rpx;
}

.big-action-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 90rpx;
  border-radius: 16rpx;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  font-size: 28rpx;
  font-weight: bold;
  border: none;
  box-shadow: 0 4rpx 15rpx rgba(102, 126, 234, 0.3);
  margin-bottom: 20rpx;
}

.big-action-btn.outline {
  background: #fff;
  color: #667eea;
  border: 2rpx solid #667eea;
}

.big-action-btn .btn-icon {
  font-size: 28rpx;
  margin-right: 10rpx;
}

/* 记录列表 */
.records-section {
  background: #fff;
  border-radius: 20rpx;
  padding: 25rpx;
  margin-bottom: 20rpx;
}

.records-title {
  display: block;
  font-size: 26rpx;
  font-weight: bold;
  color: #333;
  margin-bottom: 15rpx;
}

.records-list {
  display: flex;
  flex-direction: column;
  gap: 1rpx;
}

.record-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20rpx 0;
  border-bottom: 1rpx solid #f5f5f5;
}

.record-item:last-child {
  border-bottom: none;
}

.record-main {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  flex: 1;
}

.record-desc {
  font-size: 26rpx;
  color: #333;
}

.record-time {
  font-size: 22rpx;
  color: #999;
}

.record-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8rpx;
}

.record-player {
  font-size: 22rpx;
  color: #999;
}

.record-amount {
  font-size: 28rpx;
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

/* 结算相关 */
.summary-cards {
  display: flex;
  gap: 15rpx;
  margin-bottom: 20rpx;
}

.summary-card {
  flex: 1;
  background: #fff;
  border-radius: 20rpx;
  padding: 30rpx 20rpx;
  text-align: center;
  box-shadow: 0 2rpx 10rpx rgba(0, 0, 0, 0.05);
}

.summary-icon {
  display: block;
  font-size: 36rpx;
  margin-bottom: 10rpx;
}

.summary-value {
  display: block;
  font-size: 36rpx;
  font-weight: bold;
  color: #667eea;
  margin-bottom: 5rpx;
}

.summary-label {
  display: block;
  font-size: 22rpx;
  color: #999;
}

/* 结算结果 */
.settle-result {
  background: #fff;
  border-radius: 20rpx;
  padding: 25rpx;
}

.result-title {
  display: block;
  font-size: 26rpx;
  font-weight: bold;
  color: #333;
  margin-bottom: 20rpx;
}

.result-list {
  display: flex;
  flex-direction: column;
  gap: 15rpx;
}

.result-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20rpx;
  border-radius: 16rpx;
}

.result-item.receive {
  background: linear-gradient(135deg, #f6ffed 0%, #d9f7be 100%);
}

.result-item.pay {
  background: linear-gradient(135deg, #fff1f0 0%, #ffe0e0 100%);
}

.result-left {
  display: flex;
  align-items: center;
  gap: 15rpx;
}

.player-avatar {
  width: 60rpx;
  height: 60rpx;
  border-radius: 50%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 24rpx;
  font-weight: bold;
}

.player-avatar.large {
  width: 70rpx;
  height: 70rpx;
  font-size: 28rpx;
}

.player-info {
  display: flex;
  flex-direction: column;
  gap: 5rpx;
}

.player-name {
  font-size: 28rpx;
  font-weight: 500;
  color: #333;
}

.player-desc {
  font-size: 22rpx;
  color: #999;
}

.result-right {
  text-align: right;
}

.result-amount {
  display: block;
  font-size: 32rpx;
  font-weight: bold;
}

.result-item.receive .result-amount {
  color: #52c41a;
}

.result-item.pay .result-amount {
  color: #ff4d4f;
}

/* 玩家网格 */
.players-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 20rpx;
  margin-bottom: 20rpx;
}

.player-card {
  background: #fff;
  border-radius: 20rpx;
  padding: 30rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  box-shadow: 0 2rpx 10rpx rgba(0, 0, 0, 0.05);
}

.player-name {
  font-size: 26rpx;
  font-weight: 500;
  color: #333;
  margin: 15rpx 0 10rpx;
}

.player-tags {
  display: flex;
  gap: 10rpx;
}

.tag {
  padding: 4rpx 12rpx;
  border-radius: 12rpx;
  font-size: 20rpx;
  background: #f0f0f0;
  color: #666;
}

.tag.tag-creator {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
}

/* 空状态 */
.empty-box {
  background: #fff;
  border-radius: 20rpx;
  padding: 60rpx 40rpx;
  text-align: center;
}

.empty-icon {
  display: block;
  font-size: 64rpx;
  margin-bottom: 20rpx;
}

.empty-text {
  display: block;
  font-size: 26rpx;
  color: #666;
  margin-bottom: 10rpx;
}

.empty-hint {
  display: block;
  font-size: 22rpx;
  color: #999;
}

/* 弹窗 */
.modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-content {
  width: 85%;
  max-width: 480rpx;
  background: #fff;
  border-radius: 30rpx;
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

.amount-input-wrapper {
  position: relative;
  margin-bottom: 20rpx;
}

.currency-symbol {
  position: absolute;
  left: 20rpx;
  top: 50%;
  transform: translateY(-50%);
  font-size: 32rpx;
  color: #667eea;
  font-weight: bold;
}

.amount-input {
  width: 100%;
  height: 80rpx;
  border: 2rpx solid #e5e5e5;
  border-radius: 12rpx;
  padding: 0 20rpx 0 50rpx;
  font-size: 36rpx;
  font-weight: bold;
  text-align: center;
  color: #667eea;
  background: #f8f9ff;
}

.desc-input {
  width: 100%;
  height: 70rpx;
  border: 2rpx solid #e5e5e5;
  border-radius: 12rpx;
  padding: 0 20rpx;
  font-size: 26rpx;
  background: #f8f9ff;
}

.name-input {
  width: 100%;
  height: 80rpx;
  border: 2rpx solid #e5e5e5;
  border-radius: 12rpx;
  padding: 0 20rpx;
  font-size: 28rpx;
  background: #f8f9ff;
}

.modal-actions {
  display: flex;
  gap: 15rpx;
  margin-top: 10rpx;
}

.modal-btn {
  flex: 1;
  height: 70rpx;
  border-radius: 35rpx;
  font-size: 26rpx;
  font-weight: bold;
  border: none;
}

.modal-btn.cancel {
  background: #f5f5f5;
  color: #666;
}

.modal-btn.confirm {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
}
</style>
