import type { CodeSourceAdapter, CodePullResult } from '../types';
import type { GitDataSource } from './client';
import { mapRepo } from './mapper';

/** Adapter de GitHub: pull de repos → repos normalizados (se reflejan como Assets). */
export class GitAdapter implements CodeSourceAdapter {
  readonly provider = 'GITHUB';
  constructor(private readonly source: GitDataSource) {}

  async pull(): Promise<CodePullResult> {
    const repos = await this.source.repos();
    return { repos: repos.map(mapRepo) };
  }
}
