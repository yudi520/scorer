const fs = require('fs');
const path = require('path');

const sourceDir = path.resolve(__dirname, '../dist');
const targetDir = path.resolve(__dirname, '../platforms/android/www');

function copyDirectory(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }

  const entries = fs.readdirSync(src, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyDirectory(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

console.log('Copying H5 build to Cordova www directory...');

if (fs.existsSync(sourceDir)) {
  // Clear target directory
  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
  }

  copyDirectory(sourceDir, targetDir);
  console.log('✓ Copy completed!');
  console.log(`  Source: ${sourceDir}`);
  console.log(`  Target: ${targetDir}`);
} else {
  console.error('✗ Source directory does not exist. Please build H5 first.');
  console.error(`  Expected: ${sourceDir}`);
  process.exit(1);
}
