Component({
  properties: {
    current: {
      type: String,
      value: 'room'
    }
  },
  methods: {
    goToRoom() {
      wx.navigateTo({ url: '/pages/room/room' });
    },
    goToFund() {
      wx.navigateTo({ url: '/pages/fund/fund' });
    },
    goToTea() {
      wx.navigateTo({ url: '/pages/tea/tea' });
    },
    goToSettle() {
      wx.navigateTo({ url: '/pages/settle/settle' });
    }
  }
});
