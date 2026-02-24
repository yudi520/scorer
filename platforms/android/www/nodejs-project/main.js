/**
 * Node.js 服务器主入口文件
 * 在 Cordova APK 中运行的嵌入式服务器
 */

const cordova = require('cordova-bridge');
const http = require('http');
const fs = require('fs');
const path = require('path');

// 加载 EmbeddedServer 类
const EmbeddedServer = require('./embedded-server');

// 创建并启动服务器
const server = new EmbeddedServer();

server.start().then(serverInfo => {
  console.log('服务器信息:', serverInfo);

  // 将服务器信息发送到 Cordova 层
  cordova.channel.post('server-started', serverInfo);
}).catch(err => {
  console.error('服务器启动失败:', err);
  cordova.channel.post('server-error', { error: err.message });
});

// 监听来自 Cordova 层的消息
cordova.channel.on('message', (msg) => {
  console.log('收到来自 Cordova 的消息:', msg);

  if (msg.action === 'getServerInfo') {
    server.getServerInfo().then(info => {
      cordova.channel.post('server-info', info);
    });
  }
});

// 处理应用暂停事件
cordova.app.on('pause', (pauseLock) => {
  console.log('应用暂停，保持服务器运行');
  // 不关闭服务器，继续在后台运行
  pauseLock.release();
});

// 处理应用恢复事件
cordova.app.on('resume', () => {
  console.log('应用恢复');
  server.getServerInfo().then(info => {
    cordova.channel.post('server-resumed', info);
  });
});

module.exports = server;
