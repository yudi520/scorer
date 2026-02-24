#!/usr/bin/env node

/**
 * 启动嵌入式服务器
 */

const fs = require('fs');
const path = require('path');

console.log('🚀 启动嵌入式服务器...');

// 检查 dist/index.html 是否存在
const indexPath = path.join(__dirname, '../dist/index.html');

if (!fs.existsSync(indexPath)) {
  console.log('');
  console.log('❌ dist/index.html 不存在！');
  console.log('');
  console.log('请确保 dist 目录存在，或者运行 H5 构建：');
  console.log('   npm run build:h5');
  console.log('');
  process.exit(1);
}

// 文件存在，启动服务器
const { spawn } = require('child_process');

console.log('正在启动服务器...');
const serverPath = path.join(__dirname, '../server/embedded-server.js');

const server = spawn('node', [serverPath], {
  stdio: 'inherit',
  shell: true
});

server.on('error', (err) => {
  console.error('❌ 服务器启动失败:', err);
  process.exit(1);
});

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
