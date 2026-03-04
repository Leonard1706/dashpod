import * as fs from 'fs';
import * as path from 'path';
import { app, nativeImage } from 'electron';
import { randomUUID } from 'crypto';
import { DatabaseService } from './DatabaseService';
import type { Artifact, ArtifactType } from '@shared/types';

const THUMBNAIL_WIDTH = 400;
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20MB

const MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
};

export class ArtifactStorageService {
  private static get storageDir(): string {
    return path.join(app.getPath('userData'), 'artifacts');
  }

  private static ensureDir(dir: string): void {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  static storeFile(
    taskId: string,
    sourcePath: string,
    name?: string,
    type?: ArtifactType,
  ): Artifact {
    // Validate source file
    if (!fs.existsSync(sourcePath)) {
      throw new Error(`Source file not found: ${sourcePath}`);
    }

    const stat = fs.statSync(sourcePath);
    if (stat.size > MAX_FILE_SIZE) {
      throw new Error(`File too large (${Math.round(stat.size / 1024 / 1024)}MB). Max 20MB.`);
    }

    const ext = path.extname(sourcePath).toLowerCase();
    const mimeType = MIME_MAP[ext] || null;
    const artifactName = name || path.basename(sourcePath);
    const artifactType = type || (mimeType ? 'image' : 'image');
    const id = randomUUID();

    // Create task artifact dir
    const taskDir = path.join(this.storageDir, taskId);
    this.ensureDir(taskDir);

    // Copy file to storage
    const destPath = path.join(taskDir, `${id}${ext}`);
    fs.copyFileSync(sourcePath, destPath);

    // Generate thumbnail for images
    let thumbnailPath: string | null = null;
    if (mimeType && mimeType.startsWith('image/') && mimeType !== 'image/svg+xml') {
      thumbnailPath = this.generateThumbnail(destPath, taskDir, id);
    }

    return DatabaseService.saveArtifact({
      id,
      taskId,
      name: artifactName,
      type: artifactType,
      filePath: destPath,
      thumbnailPath,
      mimeType,
      sizeBytes: stat.size,
    });
  }

  private static generateThumbnail(
    imagePath: string,
    taskDir: string,
    artifactId: string,
  ): string | null {
    try {
      const img = nativeImage.createFromPath(imagePath);
      if (img.isEmpty()) return null;

      const size = img.getSize();
      if (size.width <= THUMBNAIL_WIDTH) {
        // Image is already small enough, use it directly
        return imagePath;
      }

      const ratio = THUMBNAIL_WIDTH / size.width;
      const resized = img.resize({
        width: THUMBNAIL_WIDTH,
        height: Math.round(size.height * ratio),
      });

      const thumbPath = path.join(taskDir, `${artifactId}_thumb.png`);
      fs.writeFileSync(thumbPath, resized.toPNG());
      return thumbPath;
    } catch (err) {
      console.error('[ArtifactStorage] Thumbnail generation failed:', err);
      return null;
    }
  }

  static deleteArtifact(id: string): void {
    const artifact = DatabaseService.getArtifact(id);
    if (!artifact) return;

    // Delete files from disk
    try {
      if (fs.existsSync(artifact.filePath)) {
        fs.unlinkSync(artifact.filePath);
      }
      if (artifact.thumbnailPath && artifact.thumbnailPath !== artifact.filePath) {
        if (fs.existsSync(artifact.thumbnailPath)) {
          fs.unlinkSync(artifact.thumbnailPath);
        }
      }
    } catch (err) {
      console.error('[ArtifactStorage] File cleanup failed:', err);
    }

    DatabaseService.deleteArtifact(id);
  }

  static getArtifacts(taskId: string): Artifact[] {
    return DatabaseService.getArtifacts(taskId);
  }
}
