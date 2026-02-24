const socketService = require('../../utils/socket.js');

function formatTime(isoString) {
  const date = new Date(isoString);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${month}-${day} ${hour}:${minute}`;
}

Page({
  data: {
    room: null,
    isOwner: false,
    teaPerPerson: 0,
    teaRecords: [],
    showModal: false,
    teaName: '',
    teaAmount: ''
  },

  onShow() {
    this.loadData();
    this.setupListeners();
  },

  setupListeners() {
    socketService.on('teaUpdated', (data) => {
      const room = wx.getStorageSync('currentRoom');
      if (room) {
        room.teaTotal = data.teaTotal;
        room.teaRecords.push(data.record);
        wx.setStorageSync('currentRoom', room);
        this.loadData();
      }
    });
  },

  loadData() {
    const room = wx.getStorageSync('currentRoom');
    const userInfo = wx.getStorageSync('userInfo');
    
    if (!room || !userInfo) {
      wx.showToast({ title: '请先加入房间', icon: 'none' });
      return;
    }

    const isOwner = room.ownerOpenid === userInfo.openid;
    const memberCount = room.members ? room.members.length : 1;
    const teaTotal = room.teaTotal || 0;
    const teaPerPerson = memberCount > 0 ? (teaTotal / memberCount).toFixed(2) : 0;
    const teaRecords = (room.teaRecords || []).reverse();

    this.setData({
      room: room,
      isOwner: isOwner,
      teaPerPerson: teaPerPerson,
      teaRecords: teaRecords
    });
  },

  showAddTeaModal() {
    this.setData({
      showModal: true,
      teaName: '',
      teaAmount: ''
    });
  },

  hideModal() {
    this.setData({ showModal: false });
  },

  onNameInput(e) {
    this.setData({ teaName: e.detail.value });
  },

  onAmountInput(e) {
    this.setData({ teaAmount: e.detail.value });
  },

  confirmAdd() {
    const { teaName, teaAmount } = this.data;
    
    if (!teaName.trim()) {
      wx.showToast({ title: '请输入茶水名称', icon: 'none' });
      return;
    }

    if (!teaAmount || parseFloat(teaAmount) <= 0) {
      wx.showToast({ title: '请输入有效金额', icon: 'none' });
      return;
    }

    const room = wx.getStorageSync('currentRoom');
    const userInfo = wx.getStorageSync('userInfo');
    const member = room.members.find(m => m.openid === userInfo.openid);
    
    socketService.send({
      type: 'addTea',
      roomCode: room.code,
      name: teaName.trim(),
      amount: parseFloat(teaAmount),
      openid: userInfo.openid,
      nickname: member ? member.nickname : '未知'
    });

    this.setData({ showModal: false });
  },

  onUnload() {
    socketService.off('teaUpdated');
  }
});
