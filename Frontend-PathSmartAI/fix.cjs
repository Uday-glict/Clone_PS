const fs = require('fs');
let content = fs.readFileSync('src/modules/knowledge-hub/pages/PathSmartDocBase.tsx', 'utf8');
content = content.replace(/\\`/g, '`').replace(/\\\$/g, '$');
fs.writeFileSync('src/modules/knowledge-hub/pages/PathSmartDocBase.tsx', content);
console.log('Done');
