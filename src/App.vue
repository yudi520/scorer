<script>
export default {
  onLaunch() {
    this.globalData = {
      userInfo: null,
      currentRoom: null
    }
  }
}
</script>

<style>
/*每个页面公共css */
@import './static/common.css';

/* H5 下 uni 内置 toast/modal 默认 z-index（约 999）低于自定义弹窗（9999+），
   操作错误等提示会被弹窗盖住；置顶到 30000 保证任何场景可见 */
/* #ifdef H5 */
uni-toast,
uni-modal {
    z-index: 30000 !important;
}
/* #endif */
</style>
