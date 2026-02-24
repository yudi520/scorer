Page({
  data: {
    room: null,
    winner: null,
    settleResults: [],
    includeTea: false,
    totalAfterTea: 0
  },

  onShow() {
    this.loadData();
  },

  loadData() {
    const room = wx.getStorageSync('currentRoom');
    
    if (!room) {
      wx.showToast({ title: '请先加入房间', icon: 'none' });
      return;
    }

    this.calculateSettle(room, this.data.includeTea);
  },

  onTeaSwitch(e) {
    const includeTea = e.detail.value;
    this.setData({ includeTea });
    this.calculateSettle(this.data.room, includeTea);
  },

  calculateSettle(room, includeTea) {
    if (!room) return;
    
    const initialBalance = room.initialBalance || 0;
    const teaTotal = room.teaTotal || 0;
    const memberCount = room.members ? room.members.length : 1;
    const teaPerPerson = memberCount > 0 ? teaTotal / memberCount : 0;

    const results = room.members.map(member => {
      let finalBalance = member.balance;
      
      if (includeTea) {
        finalBalance = member.balance - teaPerPerson;
      }
      
      const profit = finalBalance - initialBalance;
      
      return {
        ...member,
        balance: member.balance,
        finalBalance: finalBalance,
        profit: profit.toFixed(2)
      };
    });

    results.sort((a, b) => b.profit - a.profit);

    const winner = results[0];
    const totalAfterTea = includeTea ? (room.initialBalance * memberCount - teaTotal) : (room.initialBalance * memberCount);

    this.setData({
      room: room,
      winner: winner,
      settleResults: results,
      totalAfterTea: totalAfterTea.toFixed(2)
    });
  },

  shareResult() {
    const room = this.data.room;
    if (!room) {
      wx.showToast({ title: '请先加入房间', icon: 'none' });
      return;
    }
    
    const results = this.data.settleResults;
    const includeTea = this.data.includeTea;
    
    let shareText = `【${room.name}】结算结果\n`;
    shareText += `茶水费：${includeTea ? '已扣除' : '未扣除'}\n\n`;
    
    results.forEach((item, index) => {
      const emoji = item.profit > 0 ? '🔴' : (item.profit < 0 ? '🟢' : '⚪');
      shareText += `${index + 1}. ${item.nickname}: ${item.profit > 0 ? '+' : ''}¥${item.profit}\n`;
    });

    wx.setClipboardData({
      data: shareText,
      success: () => {
        wx.showToast({ title: '已复制到剪贴板', icon: 'success' });
      }
    });
  }
});
