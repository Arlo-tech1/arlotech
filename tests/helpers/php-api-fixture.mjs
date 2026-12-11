import { mkdtemp, mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const FIXTURE_PASSWORD = 'isolated-fixture-admin-password';

// These files are created in a disposable directory, never in the checkout or
// on the live host. Both native PHP tests and the browser smoke test can use it.
export async function createPhpApiFixture(directory) {
  const root = directory || await mkdtemp(join(tmpdir(), 'arlotech-api-fixture-'));
  await mkdir(join(root, 'api'), { recursive: true });
  await mkdir(join(root, 'uploads'), { recursive: true });
  await Promise.all(['auth.php', 'posts.php', 'reviews.php', 'upload.php'].map((file) => copyFile(join(repository, 'api', file), join(root, 'api', file))));
  const template = await readFile(join(repository, 'api/config.example.php'), 'utf8');
  const fixturePrelude = `<?php
// Isolate the rate-limit bucket between disposable test directories.
$_SERVER['REMOTE_ADDR'] = 'arlotech-fixture-' . hash('sha256', __DIR__);
// Reproduce the third cPanel header variant without altering production config.
if (isset($_SERVER['HTTP_X_FIXTURE_REDIRECT_AUTH'])) {
    $_SERVER['HTTP_AUTHORIZATION'] = '';
    $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] = '';
    $_SERVER['REDIRECT_HTTP_HTTP_AUTHORIZATION'] = $_SERVER['HTTP_X_FIXTURE_REDIRECT_AUTH'];
}
`;
  await writeFile(join(root, 'api/config.php'), fixturePrelude + template.replace(/^<\?php\s*/, '').replace('REPLACE_WITH_A_STRONG_PRIVATE_PASSWORD', FIXTURE_PASSWORD));
  const posts = [
    { slug: 'legacy-published', title: 'Existing public article', content: ['Legacy content.'], category: 'Design', date: 'December 11, 2026', author: 'Fixture author', readTime: '2 min read' },
    { slug: 'already-published', title: 'Published article', content: ['Public content.'], status: 'published' },
    { slug: 'private-draft', title: 'Private draft', content: ['DRAFT_CONTENT_MUST_STAY_PRIVATE'], status: 'draft' },
    { slug: 'hidden-false', title: 'Hidden boolean', content: ['HIDDEN_BOOLEAN'], published: false },
    { slug: 'hidden-zero', title: 'Hidden numeric flag', content: ['HIDDEN_ZERO'], published: 0 },
    { slug: 'hidden-string', title: 'Hidden string flag', content: ['HIDDEN_STRING'], published: 'false' },
  ];
  await writeFile(join(root, 'api/posts.json'), JSON.stringify(posts, null, 2));
  await writeFile(join(root, 'api/reviews-store.php'), `<?php\nreturn [\n ['id' => 'fixture-pending', 'name' => 'Sample Client', 'business' => 'Example Business', 'quote' => 'This is a synthetic review used only by automated tests.', 'rating' => 5, 'status' => 'pending', 'createdAt' => '2026-12-11T10:00:00Z'],\n ['id' => 'fixture-approved', 'name' => 'Approved Client', 'business' => 'Test Company', 'quote' => 'This approved review belongs only to the isolated test fixture.', 'rating' => 4, 'status' => 'approved', 'createdAt' => '2026-12-10T10:00:00Z'],\n];\n`);
  await writeFile(join(root, 'fixture-health.php'), '<?php header("Content-Type: application/json"); echo json_encode(["fixture" => "arlotech-api-test"]);');
  return { root, password: FIXTURE_PASSWORD };
}
