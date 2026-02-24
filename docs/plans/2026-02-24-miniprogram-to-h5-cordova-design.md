# 设计方案：小程序转 H5 + Cordova APK

**日期：** 2026-02-24
**项目：** Scorer 计分器
**目标：** 将微信小程序改造为 H5 应用，并通过 Cordova 打包成 Android APK

---

## 1. 项目架构

```
Scorer-H5/
├── src/                    # uni-app 源代码
│   ├── pages/             # 页面（从小程序迁移）
│   ├── components/        # 组件
│   ├── utils/             # 工具类
│   ├── static/            # 静态资源
│   ├── App.vue            # 应用入口
│   ├── main.js            # 主入口
│   └── manifest.json      # uni-app 配置
├── platforms/
│   └── android/           # Cordova Android 项目
├── unpackage/             # 编译输出
│   └── dist/
│       └── build/         # H5 构建产物（用于 Cordova）
└── package.json
```

---

## 2. 核心改造点

### 2.1 API 适配

| 小程序 API | uni-app API | 说明 |
|-----------|-------------|------|
| `wx.connectSocket` | `uni.connectSocket` | WebSocket 连接 |
| `wx.onSocketOpen` | `uni.onSocketOpen` | 连接成功事件 |
| `wx.onSocketMessage` | `uni.onSocketMessage` | 消息接收事件 |
| `wx.onSocketError` | `uni.onSocketError` | 错误事件 |
| `wx.onSocketClose` | `uni.onSocketClose` | 连接关闭事件 |
| `wx.sendSocketMessage` | `uni.sendSocketMessage` | 发送消息 |
| `wx.closeSocket` | `uni.closeSocket` | 关闭连接 |
| `wx.getStorageSync` | `uni.getStorageSync` | 同步读取本地存储 |
| `wx.setStorageSync` | `uni.setStorageSync` | 同步写入本地存储 |
| `wx.navigateTo` | `uni.navigateTo` | 页面跳转（保留当前页） |
| `wx.redirectTo` | `uni.redirectTo` | 页面重定向 |
| `wx.showToast` | `uni.showToast` | 显示提示信息 |

### 2.2 条件编译

对于平台差异部分使用条件编译：

```javascript
// #ifdef H5
// H5 特定代码
const platform = 'h5';
// #endif

// #ifdef MP-WEIXIN
// 小程序特定代码
const platform = 'mp-weixin';
// #endif

// #ifdef APP-PLUS
// App 特定代码
const platform = 'app-plus';
// #endif
```

### 2.3 用户标识机制

**需求：** 在 H5/Android 环境中替代小程序的 openid 机制

**方案：**
- H5 环境首次启动时生成随机 OpenID
- 格式保持与小程序一致：`user_xxxxx`
- 生成后存储在 localStorage 中
- 后续启动直接读取，保持用户身份一致

**实现：**
```javascript
function generateOpenid() {
  return 'user_' + Math.random().toString(36).substring(2, 15);
}

function getUserInfo() {
  let userInfo = uni.getStorageSync('userInfo');
  if (!userInfo) {
    userInfo = {
      openid: generateOpenid(),
      nickname: '玩家' + Math.floor(Math.random() * 1000)
    };
    uni.setStorageSync('userInfo', userInfo);
  }
  return userInfo;
}
```

### 2.4 WebSocket 连接

- 保持现有协议不变
- 服务器地址：`ws://localhost:8080`
- 使用 `uni.connectSocket` 替代 `wx.connectSocket`
- socketService.js 需要将所有 `wx.` 前缀替换为 `uni.`

### 2.5 Cordova 集成

**Cordova Android 项目配置：**

1. **创建项目：**
```bash
cordova create platforms/android com.example.scorer Scorer
```

2. **添加 Android 平台：**
```bash
cd platforms/android
cordova platform add android
```

3. **配置必需插件：**
```bash
cordova plugin add cordova-plugin-statusbar      # 状态栏控制
cordova plugin add cordova-plugin-whitelist       # 网络白名单
cordova plugin add cordova-plugin-network-information  # 网络状态
cordova plugin add cordova-plugin-device          # 设备信息
cordova plugin add cordova-plugin-splashscreen    # 启动画面
```

4. **config.xml 配置：**
```xml
<widget id="com.example.scorer" version="1.0.0">
    <name>计分器</name>
    <description>房间账目管理应用</description>
    <author>Your Name</author>

    <content src="index.html" />

    <access origin="*" />
    <allow-navigation href="*" />

    <preference name="StatusBarOverlaysWebView" value="true" />
    <preference name="StatusBarBackgroundColor" value="#1890ff" />
</widget>
```

---

## 3. 页面迁移清单

| 小程序页面 | uni-app 页面 | 改动内容 |
|-----------|-------------|---------|
| `pages/index/index` | `pages/index/index.vue` | wx → uni API 替换 |
| `pages/room/create/create` | `pages/room/create/create.vue` | wx → uni API 替换 |
| `pages/room/room` | `pages/room/room.vue` | wx → uni API 替换 |
| `pages/fund/fund` | `pages/fund/fund.vue` | wx → uni API 替换 |
| `pages/tea/tea` | `pages/tea/tea.vue` | wx → uni API 替换 |
| `pages/settle/settle` | `pages/settle/settle.vue` | wx → uni API 替换 |
| `components/tabbar` | `components/tabbar/tabbar.vue` | 组件迁移 |

**文件转换示例：**

| 原文件 | uni-app 文件 |
|-------|-------------|
| `.wxml` | `.vue` (template 部分) |
| `.wxss` | `.vue` (style 部分) |
| `.js` | `.vue` (script 部分) |
| `.json` | `pages.json` (页面配置) |

---

## 4. 数据流

```
┌─────────────────────────────────────────────────────────────┐
│                        用户操作                              │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                    uni-app 页面                              │
│  (index.vue, room.vue, fund.vue, tea.vue, settle.vue)       │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                 socketService (uni API)                      │
│  - uni.connectSocket()                                       │
│  - uni.sendSocketMessage()                                   │
│  - uni.onSocketMessage()                                     │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│              WebSocket Server (ws://localhost:8080)          │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                      响应处理                                │
│  - 消息解析                                                   │
│  - 业务逻辑处理                                               │
│  - 页面状态更新                                               │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│            uni.getStorageSync / uni.setStorageSync           │
│                   (本地数据持久化)                            │
└─────────────────────────────────────────────────────────────┘
```

---

## 5. 构建流程

```
┌─────────────────────────────────────────────────────────────┐
│                   1. uni-app 开发                            │
│              - 编写 .vue 页面和组件                           │
│              - 使用 uni API                                  │
│              - 配置 manifest.json 和 pages.json               │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│          2. npm run build:h5                                │
│     (编译到 unpackage/dist/build/h5 目录)                    │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│     3. 复制 H5 构建产物到 Cordova 项目 www 目录              │
│      (可使用脚本自动化: copy-to-cordova.js)                   │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│          4. cordova build android                           │
│             (生成 APK 文件)                                   │
│                                                              │
│     输出: platforms/android/app/build/outputs/apk/           │
└─────────────────────────────────────────────────────────────┘
```

---

## 6. 技术栈

| 类别 | 技术 |
|-----|------|
| 框架 | uni-app |
| 语言 | Vue.js (Options API) |
| UI 组件 | 原有小程序样式移植 |
| 通信 | WebSocket (uni.connectSocket) |
| 存储 | uni.getStorageSync/setStorageSync |
| 打包 | Cordova Android |
| 开发工具 | HBuilderX 或 VS Code + CLI |

---

## 7. 风险与注意事项

1. **WebSocket 连接安全：** 目前使用 `ws://localhost:8080`，生产环境需改为 `wss://` 并配置正确域名

2. **本地存储限制：** localStorage 有容量限制（通常 5MB），需注意数据量控制

3. **Android 版本兼容：** 最低建议 Android 5.0+ (API 21+)

4. **网络权限：** Android 需要在 AndroidManifest.xml 中配置网络权限

5. **调试方式：**
   - H5：浏览器开发者工具
   - Android：Chrome 远程调试 + `chrome://inspect`

---

## 8. 成功标准

- [ ] 所有 6 个页面正常显示和交互
- [ ] WebSocket 连接稳定，消息收发正常
- [ ] 本地存储功能正常
- [ ] 页面路由跳转正常
- [ ] APK 可在 Android 设备上安装运行
- [ ] 启动画面和状态栏显示正常
