const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

test('server starts and serves the localized page, locale API, and stylesheet', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ace-website-test-'));
  const serverPath = path.join(__dirname, 'server.js');
  const script = `
    const assert = require('node:assert/strict');
    const app = require(${JSON.stringify(serverPath)});
    const server = app.listen(0, async () => {
      let exitCode = 0;
      try {
        const origin = \`http://127.0.0.1:\${server.address().port}\`;
        const root = await fetch(origin, { redirect: 'manual' });
        assert.equal(root.status, 302);
        assert.equal(root.headers.get('location'), '/fr');

        const page = await fetch(\`\${origin}/fr\`, { headers: { accept: 'text/html' } });
        const html = await page.text();
        assert.equal(page.status, 200);
        assert.match(html, /<html lang="fr"/);
        assert.match(html, /window\\.__INITIAL_LANG__ = 'fr'/);
        assert.doesNotMatch(html, /id="csp-nonce" content="">/);

        const locale = await fetch(\`\${origin}/api/locales/en\`);
        assert.equal(locale.status, 200);
        assert.equal((await locale.json()).meta.ogLocale, 'en-US');

        const stylesheet = await fetch(\`\${origin}/styles.css\`);
        assert.equal(stylesheet.status, 200);
        assert.match(stylesheet.headers.get('content-type'), /text\\/css/);
        assert.match(await stylesheet.text(), /:root/);
      } catch (error) {
        console.error(error);
        exitCode = 1;
      }
      server.close(() => process.exit(exitCode));
    });
  `;

  try {
    const result = spawnSync(process.execPath, ['-e', script], {
      cwd: __dirname,
      env: {
        ...process.env,
        DB_PATH: path.join(tempDir, 'stats.db'),
        VERCEL: '',
        TURSO_DATABASE_URL: '',
        TURSO_AUTH_TOKEN: '',
      },
      encoding: 'utf8',
      timeout: 15000,
    });

    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
