// Vercel отдаёт папку public как сайт, поэтому копируем туда index.html.
const fs = require('fs'), path = require('path');
fs.mkdirSync(path.join(__dirname, '..', 'public'), { recursive: true });
fs.copyFileSync(path.join(__dirname, '..', 'index.html'), path.join(__dirname, '..', 'public', 'index.html'));
console.log('index.html -> public/index.html');
