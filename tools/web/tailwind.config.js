// Pre-builds only the Tailwind classes that index.html uses (see tools/build_web.py).
const path = require('path');
module.exports = {
  content: [path.join(__dirname, '..', '..', 'index.html')],
  theme: { extend: {} },
  plugins: [],
};
