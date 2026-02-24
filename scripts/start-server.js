#!/usr/bin/env node

/**
 * 简单启动脚本 - 直接使用现有的 dist/index.html
 * 这个脚本用于快速测试，不需要等待完整的 H5 构建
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

console.log('🚀 启动嵌入式服务器...');

// 启动嵌入式服务器
const serverPath = path.join(__dirname, '../server/embedded-server.js');

const server = spawn('node', [serverPath], {
  stdio: ['inherit', 'pipe'],
  shell: true
});

// 收集服务器的输出
let serverOutput = '';

server.stdout.on('data', (data) => {
  serverOutput += data.toString();
  console.log(data.toString());
});

server.stderr.on('data', (data) => {
  console.error(data.toString());
});

// 等待服务器启动完成的标志
server.on('error', (err) => {
  console.error('❌ 服务器启动失败:', err);
  process.exit(1);
});

// 等待几秒确认服务器启动
setTimeout(() => {
  if (serverOutput.includes('服务器已启动') || serverOutput.includes('✅')) {
    console.log('✅ 嵌入式服务器已启动在 http://localhost:8080');
    console.log('');
    console.log('📝 当前配置：');
    console.log('   - 静态文件目录: dist/');
    console.log('   - WebSocket 服务: ws://localhost:8080');
    console.log('');
    console.log('💡 提示：');
    console.log('   - 浏览器访问: http://localhost:8080');
    console.log('   - 局域网访问: http://<你的IP>:8080');
    console.log('   - 按 Ctrl+C 停止服务器');
    console.log('');
  } else {
    console.log('⚠️  服务器启动超时，但进程仍在运行...');
    console.log('如果服务器正常启动，日志会继续输出');
    console.log('');
  }
}, 3000);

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
