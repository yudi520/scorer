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

// 使用 pipe 来捕获输出
const server = spawn('node', [serverPath], {
  stdio: ['pipe', 'pipe', 'inherit'],
  shell: false  // 不使用 shell
});

// 收集所有输出
let serverOutput = '';
let serverError = '';

server.stdout.on('data', (data) => {
  serverOutput += data.toString();
  console.log(data.toString()); // 实时输出
});

server.stderr.on('data', (data) => {
  serverError += data.toString();
  console.error(data.toString()); // 实时输出错误
});

server.on('error', (err) => {
  console.error('❌ 服务器启动失败:', err);
  process.exit(1);
});

// 等待服务器启动
setTimeout(() => {
  if (serverOutput.includes('服务器已启动') || serverOutput.includes('✅')) {
    console.log('');
    console.log('✅ 嵌入式服务器已启动在 http://localhost:8080');
    console.log('');
    console.log('📝 服务器信息：');
    if (serverOutput.includes('http://')) {
      const match = serverOutput.match(/局域网地址: (http:\/\/[\d.]+:[\d]+)/);
      if (match && match[1]) {
        console.log(`   - 访问地址: ${match[1]}`);
      }
    }
    console.log('   - WebSocket: ws://localhost:8080');
    console.log('');
    console.log('💡 提示：');
    console.log('   - 浏览器访问: http://localhost:8080');
    console.log('   - 局域网设备访问: http://<你的IP>:8080');
    console.log('   - 按 Ctrl+C 停止服务器');
    console.log('');
  } else if (serverError) {
    console.log('❌ 服务器启动时出现错误！');
    console.log('错误信息:', serverError);
  } else {
    console.log('⚠️  服务器启动中，但尚未看到启动日志...');
    console.log('请检查 dist/index.html 是否存在');
    console.log('');
  }
}, 5000);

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
