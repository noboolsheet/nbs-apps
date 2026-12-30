import type { DocumentSourceAdapter, DrivePullResult } from '../types';
import type { DriveDataSource } from './client';
import { mapDriveFile } from './mapper';

/** Adapter de Google Drive: pull de archivos → referencias (se reflejan como Documents). */
export class DriveAdapter implements DocumentSourceAdapter {
  readonly provider = 'GDRIVE';
  constructor(private readonly source: DriveDataSource) {}

  async pull(): Promise<DrivePullResult> {
    const files = await this.source.files();
    return { files: files.map(mapDriveFile) };
  }
}
