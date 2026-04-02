// 全局应用入口（JS 版本，供不支持 TS 的环境使用）
const { auth } = require('./services/auth');

App({
  onLaunch() {
    try {
      const { network } = require('./services/network');
      network.init();
    } catch (e) {
      console.warn('network init failed', e);
    }
    // 已登录时静默拉取服务端数据，避免重新打开小程序后数据丢失
    if (auth.isLoggedIn()) {
      try {
        const { syncSilent } = require('./services/sync');
        syncSilent();
      } catch (e) {
        console.warn('sync on launch failed', e);
      }
    }
    // 检查登录状态
    this.checkLoginStatus();
  },
  
  /**
   * 检查登录状态，如果未登录且需要登录，则提示
   */
  checkLoginStatus() {
    // 这里不强制跳转，因为本地功能不需要登录
    // 只在需要同步时才检查登录状态
  },
  
  /**
   * 确保已登录，如果未登录则跳转到登录页
   * @returns {boolean} 是否已登录
   */
  ensureLoggedIn() {
    if (auth.isLoggedIn()) {
      return true;
    }
    
    wx.showModal({
      title: '提示',
      content: '此功能需要登录，是否前往登录？',
      success: (res) => {
        if (res.confirm) {
          wx.navigateTo({
            url: '/pages/login/index'
          });
        }
      }
    });
    
    return false;
  },
  
  globalData: {}
});
