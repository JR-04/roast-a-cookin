// Talking to GitHub, where the recipe book lives. Used to add a photo from the phone:
// the photo and the recipe's "photo" line are saved together as one change, and the live app
// rebuilds itself a minute or two later. This file has no imports so it can also be tested on its own.

export interface Repo {
  owner: string;
  repo: string;
  branch: string;
}

/** The recipe book on GitHub. */
export const BOOK: Repo = { owner: 'JR-04', repo: 'roast-a-cookin', branch: 'main' };

export class GitHubError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function api<T>(token: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`https://api.github.com${path}`, {
      method: init.method ?? 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new GitHubError(0, "Couldn't reach GitHub. Check you're online and try again.");
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new GitHubError(res.status, explain(res.status, detail));
  }
  return (await res.json()) as T;
}

/** Plain-English messages for GitHub's errors. */
function explain(status: number, detail: string): string {
  if (status === 401) return "GitHub didn't accept the key. It may have expired: make a new one and connect again.";
  if (status === 403 || (status === 404 && /resource not accessible/i.test(detail))) {
    return "The key can't change the recipe book. When making it, set Contents to 'Read and write'.";
  }
  if (status === 404) return "The key can't see the recipe book. When making it, choose the roast-a-cookin repository.";
  if (status === 409 || status === 422) return 'Something else changed the book at the same moment. Try again.';
  return `GitHub said no (error ${status}). Try again in a minute.`;
}

/** Checks a key can reach the recipe book (throws a GitHubError with a plain-English message if not). */
export async function checkKey(token: string, book: Repo = BOOK): Promise<void> {
  await api(token, `/repos/${book.owner}/${book.repo}`);
}

function decodeBase64Utf8(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Sets "photo" in a recipe file's text, keeping the rest of the file exactly as it was. */
export function setPhotoLine(json: string, photoPath: string): string {
  let out: string;
  if (/"photo"\s*:\s*"[^"]*"/.test(json)) {
    out = json.replace(/"photo"\s*:\s*"[^"]*"/, `"photo": "${photoPath}"`);
  } else if (/\n([ \t]*)"order"\s*:\s*[^,\n]+,/.test(json)) {
    out = json.replace(/(\n([ \t]*)"order"\s*:\s*[^,\n]+,)/, `$1\n$2"photo": "${photoPath}",`);
  } else {
    const data = JSON.parse(json);
    data.photo = photoPath;
    out = `${JSON.stringify(data, null, 2)}\n`;
  }
  JSON.parse(out); // never save a broken file
  return out;
}

/**
 * Saves a photo into the book as images/<recipe-id>.jpg and points the recipe at it,
 * in a single change ("commit"). jpegBase64 is the photo's bytes as base64.
 */
export async function addPhotoToBook(
  token: string,
  recipeId: string,
  title: string,
  jpegBase64: string,
  book: Repo = BOOK,
): Promise<void> {
  const base = `/repos/${book.owner}/${book.repo}`;
  const ref = await api<{ object: { sha: string } }>(token, `${base}/git/ref/heads/${book.branch}`);
  const head = await api<{ tree: { sha: string } }>(token, `${base}/git/commits/${ref.object.sha}`);
  const file = await api<{ content: string }>(token, `${base}/contents/recipes/${recipeId}.json?ref=${book.branch}`);
  const photoPath = `images/${recipeId}.jpg`;
  const recipeText = setPhotoLine(decodeBase64Utf8(file.content), photoPath);

  const blob = await api<{ sha: string }>(token, `${base}/git/blobs`, {
    method: 'POST',
    body: { content: jpegBase64, encoding: 'base64' },
  });
  const tree = await api<{ sha: string }>(token, `${base}/git/trees`, {
    method: 'POST',
    body: {
      base_tree: head.tree.sha,
      tree: [
        { path: photoPath, mode: '100644', type: 'blob', sha: blob.sha },
        { path: `recipes/${recipeId}.json`, mode: '100644', type: 'blob', content: recipeText },
      ],
    },
  });
  const commit = await api<{ sha: string }>(token, `${base}/git/commits`, {
    method: 'POST',
    body: { message: `Add photo for ${title} (from phone)`, tree: tree.sha, parents: [ref.object.sha] },
  });
  await api(token, `${base}/git/refs/heads/${book.branch}`, { method: 'PATCH', body: { sha: commit.sha } });
}
