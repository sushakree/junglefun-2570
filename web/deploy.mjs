// build แล้ว push โฟลเดอร์ dist ขึ้น branch gh-pages:  npm run deploy
import { execSync } from 'node:child_process';
import fs from 'node:fs';
const run = (c, o = {}) => execSync(c, { stdio: 'inherit', ...o });
run('npx vite build');
const remote = execSync('git remote get-url origin').toString().trim();
fs.writeFileSync('dist/.nojekyll', '');
run('git init -q -b gh-pages', { cwd: 'dist' });
run('git add -A', { cwd: 'dist' });
run('git -c user.name=deploy -c user.email=deploy@users.noreply.github.com commit -qm "deploy ' + new Date().toISOString() + '"', { cwd: 'dist' });
run(`git push -f -q ${remote} gh-pages`, { cwd: 'dist' });
fs.rmSync('dist/.git', { recursive: true, force: true });
console.log('deployed → https://sushakree.github.io/junglefun-2570/');
