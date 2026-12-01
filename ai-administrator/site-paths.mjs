import { existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export function defaultSiteRoot() {
  const repositoryIndex = fileURLToPath(new URL('../index.html', import.meta.url));
  if (existsSync(repositoryIndex)) return dirname(repositoryIndex);

  const workspaceIndex = fileURLToPath(new URL('../public_html/index.html', import.meta.url));
  if (existsSync(workspaceIndex)) return dirname(workspaceIndex);

  throw new Error('Could not find the Arlotech site files.');
}
