const fs = require('fs');

function patchCordovaConfig(configPath) {
  let xml = fs.readFileSync(configPath, 'utf8');

  if (xml.includes('StatusBarOverlaysWebView')) {
    xml = xml.replace(/<preference name="StatusBarOverlaysWebView" value="[^"]*" \/>/g, '<preference name="StatusBarOverlaysWebView" value="false" />');
  } else {
    xml = xml.replace('</widget>', '    <preference name="StatusBarOverlaysWebView" value="false" />\n</widget>');
  }

  if (xml.includes('StatusBarBackgroundColor')) {
    xml = xml.replace(/<preference name="StatusBarBackgroundColor" value="[^"]*" \/>/g, '<preference name="StatusBarBackgroundColor" value="#FFFFFF" />');
  } else {
    xml = xml.replace('</widget>', '    <preference name="StatusBarBackgroundColor" value="#FFFFFF" />\n</widget>');
  }

  if (xml.includes('name="Fullscreen"')) {
    xml = xml.replace(/<preference name="Fullscreen" value="[^"]*" \/>/g, '<preference name="Fullscreen" value="true" />');
  } else {
    xml = xml.replace('</widget>', '    <preference name="Fullscreen" value="true" />\n</widget>');
  }

  // 页面源改为 http://localhost（cordova-android 10+ 默认 https）。
  // https 页面发起 ws:// 会被 Chromium 拒绝（"An insecure WebSocket connection
  // may not be initiated from a page loaded over HTTPS"），且该限制不受
  // MIXED_CONTENT_ALWAYS_ALLOW 影响；改用 http 源后 http/ws 请求均无混合内容问题。
  // 注意：本项目的 cordova-android 平台源码（ConfigXmlParser/PluginManager）
  // 读取的偏好名是旧式的 "scheme"，不是文档里的 "AndroidScheme"，两个都写上兜底
  if (xml.includes('name="AndroidScheme"')) {
    xml = xml.replace(/<preference name="AndroidScheme" value="[^"]*" \/>/g, '<preference name="AndroidScheme" value="http" />');
  } else {
    xml = xml.replace('</widget>', '    <preference name="AndroidScheme" value="http" />\n</widget>');
  }
  if (xml.includes('name="scheme"')) {
    xml = xml.replace(/<preference name="scheme" value="[^"]*" \/>/g, '<preference name="scheme" value="http" />');
  } else {
    xml = xml.replace('</widget>', '    <preference name="scheme" value="http" />\n</widget>');
  }

  fs.writeFileSync(configPath, xml, 'utf8');
  console.log(`Patched Cordova preferences in ${configPath}`);
}

if (require.main === module) {
  const configPath = process.argv[2];
  if (!configPath) {
    console.error('Usage: node scripts/patch-cordova-config.js <config.xml>');
    process.exit(1);
  }
  patchCordovaConfig(configPath);
}

module.exports = { patchCordovaConfig };
