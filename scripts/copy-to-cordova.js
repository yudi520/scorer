const fs = require('fs');
const path = require('path');

const h5BuildPath = path.join(__dirname, '../dist/build/h5');
const cordovaWWWPath = path.join(__dirname, '../platforms/android/www');
const serverDestPath = path.join(__dirname, '../platforms/android/www/nodejs-project');

// 复制 H5 构建到 Cordova www
function copyRecursiveSync(src, dest) {
  const exists = fs.existsSync(src);
  const stats = exists && fs.statSync(src);
  const isDirectory = exists && stats.isDirectory();

  if (isDirectory) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    fs.readdirSync(src).forEach(child => {
      copyRecursiveSync(path.join(src, child), path.join(dest, child));
    });
  } else {
    fs.copyFileSync(src, dest);
  }
}

console.log('Copying H5 build and server files to Cordova...');

// 清空并复制 www
if (fs.existsSync(cordovaWWWPath)) {
  fs.readdirSync(cordovaWWWPath).forEach(file => {
    const filePath = path.join(cordovaWWWPath, file);
    const stat = fs.statSync(filePath);
    if (stat.isFile()) {
      fs.unlinkSync(filePath);
    }
  });
}

copyRecursiveSync(h5BuildPath, cordovaWWWPath);

// 复制服务器文件到 nodejs-project
if (!fs.existsSync(serverDestPath)) {
  fs.mkdirSync(serverDestPath, { recursive: true });
}

// 复制嵌入式服务器文件
fs.copyFileSync(
  path.join(__dirname, '../server/embedded-server.js'),
  path.join(serverDestPath, 'embedded-server.js')
);

// 复制 nodejs-project 的 main.js 和 package.json
const nodeProjectSource = path.join(__dirname, '../platforms/android/www/nodejs-project');

if (fs.existsSync(nodeProjectSource)) {
  const mainJsSource = path.join(nodeProjectSource, 'main.js');
  const packageJsonSource = path.join(nodeProjectSource, 'package.json');

  if (fs.existsSync(mainJsSource)) {
    fs.copyFileSync(mainJsSource, path.join(serverDestPath, 'main.js'));
  }

  if (fs.existsSync(packageJsonSource)) {
    fs.copyFileSync(packageJsonSource, path.join(serverDestPath, 'package.json'));
  }
}

console.log('✓ Copy completed!');
console.log(`  H5 Source: ${h5BuildPath}`);
console.log(`  Cordova Target: ${cordovaWWWPath}`);
console.log(`  Server Files: ${serverDestPath}`);
