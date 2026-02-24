# 计分器 H5 应用

基于 uni-app 开发的计分器应用，支持 H5 和 Android 平台。

## 功能特性

- 创建/加入房间
- 资金管理
- 茶水费用记录
- 结算功能
- 实时 WebSocket 通信

## 开发

### 安装依赖

```bash
npm install
```

### H5 开发

```bash
npm run dev:h5
```

### 构建 H5

```bash
npm run build:h5
```

## Android APK 构建

### 前置要求

- Node.js
- Android SDK
- Gradle
- Cordova CLI

安装 Cordova:
```bash
npm install -g cordova
```

### 构建步骤

```bash
# 1. 构建 H5 并复制到 Cordova
npm run build:h5
npm run copy:cordova

# 2. 构建 APK
cd platforms/android
cordova build android

# 或使用一键构建脚本
npm run build:apk
```

### APK 输出位置

```
platforms/android/app/build/outputs/apk/
```

## 项目结构

```
src/
├── pages/           # 页面
│   ├── index/       # 首页
│   ├── room/        # 房间相关页面
│   ├── fund/        # 资金管理
│   ├── tea/         # 茶水费用
│   └── settle/      # 结算
├── components/      # 组件
├── utils/           # 工具类
├── static/          # 静态资源
├── App.vue          # 根组件
├── main.js          # 入口文件
├── manifest.json    # uni-app 配置
└── pages.json       # 页面配置

platforms/
└── android/         # Cordova Android 项目
    ├── config.xml   # Cordova 配置
    ├── www/         # H5 构建输出目录
    └── package.json # Cordova 依赖

scripts/
├── copy-to-cordova.js    # 复制 H5 到 Cordova
└── build-apk.sh          # APK 构建脚本
```

## 技术栈

- uni-app
- Vue.js 3
- Vite
- Cordova
- WebSocket

## WebSocket 服务器

默认连接到 `ws://localhost:8080`，请确保服务器运行。

服务器代码位于 `server/` 目录:
```bash
cd server
npm install
node server.js
```

## 可用脚本

### 开发
- `npm run dev:h5` - 启动 H5 开发服务器
- `npm run dev:mp-weixin` - 启动微信小程序开发

### 构建
- `npm run build:h5` - 构建 H5 生产版本
- `npm run build:mp-weixin` - 构建微信小程序
- `npm run copy:cordova` - 复制 H5 构建到 Cordova
- `npm run build:apk` - 一键构建 Android APK

## 配置说明

### WebSocket 地址

修改 `src/utils/socketService.js` 中的服务器地址:
```javascript
const wsUrl = 'ws://your-server:8080';
```

### Cordova 配置

编辑 `platforms/android/config.xml` 来修改:
- 应用 ID
- 版本号
- 权限
- 平台特定设置

## 故障排除

### H5 构建失败
确保所有依赖已安装:
```bash
npm install
```

### Cordova 构建失败
1. 确保 Android SDK 已正确安装
2. 设置 ANDROID_HOME 环境变量
3. 检查 Gradle 是否正确配置

### APK 安装失败
- 检查 Android 版本兼容性 (最低 API 21)
- 允许安装未知来源应用

## 许可证

MIT
