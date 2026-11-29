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
