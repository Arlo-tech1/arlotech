import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { join } from 'node:path';
import { defaultSiteRoot } from './site-paths.mjs';
import { runBlogAssistant } from './blog-assistant.mjs';
import { createGeminiProvider } from './gemini.mjs';
import { createSiteInspector } from './site-inspector.mjs';

const input = createInterface({ input: process.stdin, output: process.stdout });
const siteRoot = defaultSiteRoot();
const postsFile = join(siteRoot, 'api', 'posts.json');
const inspectSite = createSiteInspector({ siteRoot });
const history = [];
try {
  const provider = createGeminiProvider();
  const listPosts = async () => JSON.parse(await readFile(postsFile, 'utf8'));
  while (true) {
    const prompt = (await input.question('Arlotech blog instruction (or /exit)> ')).trim();
    if (prompt === '/exit') break;
    if (!prompt) continue;
    try {
      const result = await runBlogAssistant({ provider, listPosts, inspectSite, prompt, history });
      console.log(JSON.stringify(result, null, 2));
      const text = result.proposal ? JSON.stringify(result.proposal).slice(0, 3600) : result.message;
      history.push({ role: 'user', text: prompt }, { role: 'assistant', text });
      if (history.length > 8) history.splice(0, history.length - 8);
    } catch (error) {
      console.error(error.message);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  input.close();
}
