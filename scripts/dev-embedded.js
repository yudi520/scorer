#!/usr/bin/env node

/**
 * 开发模式启动脚本
 * 同时启动嵌入式服务器和 Vite 开发服务器（用于热重载）
 */

const { spawn } = require('child_process');
const path = require('path');

console.log('🚀 启动开发服务器...');

// 启动嵌入式服务器
const serverPath = path.join(__dirname, '../server/embedded-server.js');
const server = spawn('node', [serverPath], {
  stdio: 'inherit',
  shell: true
});

server.on('error', (err) => {
  console.error('❌ 服务器启动失败:', err);
  process.exit(1);
});

console.log('✅ 嵌入式服务器已启动在 http://localhost:8080');
console.log('');
console.log('💡 提示：');
console.log('   - 访问 http://localhost:8080 查看应用');
console.log('   - 局域网设备访问 http://<你的IP>:8080');
console.log('   - 按 Ctrl+C 停止服务器');
console.log('');

// 优雅退出
process.on('SIGINT', () => {
  console.log('\n🛑 正在停止服务器...');
  server.kill();
  process.exit(0);
});

process.on('SIGTERM', () => {
  server.kill();
  process.exit(0);
});
