/**
 * Fuente de datos de Git/GitHub. Interfaz inyectable (fixture en tests). La implementación HTTP
 * usa la API REST de GitHub para listar repos. Sólo metadata (nombre, descripción, URLs).
 */
import { withTimeout } from '../http';

export type GitRawRepo = { id: number | string; [key: string]: unknown };

/** Extrae la URL `rel="next"` del header `Link` de GitHub (paginación), o null si no hay más páginas. */
function nextLink(link: string | null): string | null {
  if (!link) return null;
  for (const part of link.split(',')) {
    const m = part.match(/<([^>]+)>\s*;\s*rel="next"/);
    if (m) return m[1] ?? null;
  }
  return null;
}

export interface GitDataSource {
  ping(): Promise<boolean>;
  repos(): Promise<GitRawRepo[]>;
}

export interface GitHubHttpConfig {
  token: string; // secreto, desde env (GITHUB_TOKEN)
  owner?: string; // usuario/org: filtra los repos del token (/user/repos) por su dueño; sin él, todos
  baseUrl?: string; // default https://api.github.com
  fetchImpl?: typeof fetch;
}

export class HttpGitHubDataSource implements GitDataSource {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly owner?: string;
  private readonly f: typeof fetch;

  constructor(config: GitHubHttpConfig) {
    this.baseUrl = (config.baseUrl ?? 'https://api.github.com').replace(/\/$/, '');
    this.token = config.token;
    this.owner = config.owner;
    this.f = withTimeout(config.fetchImpl ?? fetch);
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
  }

  /**
   * Siempre `/user/repos` (los del token, privados incluidos) y, con `owner`, se filtran por su dueño (F-49 #20).
   * `/users/{owner}/repos` sólo devuelve los PÚBLICOS: con `GITHUB_OWNER` puesto, los privados desaparecían del pull
   * y la reconciliación los archivaba.
   */
  private path(): string {
    return `/user/repos?per_page=100`;
  }

  private ownedByOwner(repo: GitRawRepo): boolean {
    if (!this.owner) return true;
    const login = (repo.owner as { login?: unknown } | undefined)?.login;
    return typeof login === 'string' && login.toLowerCase() === this.owner.toLowerCase();
  }

  async ping(): Promise<boolean> {
    try {
      const res = await this.f(`${this.baseUrl}/rate_limit`, { headers: this.headers() });
      return res.ok;
    } catch {
      return false;
    }
  }

  async repos(): Promise<GitRawRepo[]> {
    // Paginación real: seguir `Link: rel="next"` hasta agotar (antes solo traía la 1ª página → tope de 100 repos).
    // Las URLs de `next` son absolutas (las devuelve GitHub), se pasan tal cual. Tope de páginas por seguridad.
    // Si se alcanza el tope, el pull está TRUNCADO: desde M40 el sync archiva lo que no viene en el pull, así
    // que devolverlo a medias archivaría los repos que faltan. Se lanza y el sync falla en vez de tocar nada.
    const MAX_PAGES = 50;
    const all: GitRawRepo[] = [];
    let url: string | null = `${this.baseUrl}${this.path()}`;
    for (let page = 0; url && page < MAX_PAGES; page++) {
      const res = await this.f(url, { headers: this.headers() });
      if (!res.ok) throw new Error(`GitHub repos → HTTP ${res.status}`);
      const json = await res.json();
      if (Array.isArray(json)) all.push(...(json as GitRawRepo[]));
      url = nextLink(res.headers.get('link'));
    }
    if (url) throw new Error(`GitHub repos: tope de ${MAX_PAGES} páginas alcanzado; el pull está incompleto`);
    return all.filter((r) => this.ownedByOwner(r));
  }
}
