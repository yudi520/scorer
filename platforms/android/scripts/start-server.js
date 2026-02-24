/**
 * Cordova 启动脚本
 * 在 APP 启动时自动启动 Node.js 服务器
 */

const EmbeddedServer = require('../node/embedded-server');

// 创建并启动服务器
const server = new EmbeddedServer();

server.start().then(serverInfo => {
  console.log('服务器信息:', serverInfo);

  // 将服务器信息存储为全局变量，供 Cordova 调用
  global.embeddedServer = server;
  global.serverInfo = serverInfo;
}).catch(err => {
  console.error('服务器启动失败:', err);
});
