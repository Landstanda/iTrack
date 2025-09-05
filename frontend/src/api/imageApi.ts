import type { ImageMetadata, FolderMetadata } from '@/types/imageTypes';
import { getStorageStrategy, LocalImageStorage, hasLocalStorage } from '@/utils/imageStorage';
// Local folder index for empty-folder support in local mode
const FOLDER_INDEX_KEY = 'blink_speech_folder_index';

const memoryFolderIndex = new Set<string>();

function readFolderIndex(): string[] {
  try {
    if (hasLocalStorage()) {
      const raw = window.localStorage.getItem(FOLDER_INDEX_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr)
        ? arr.filter((s) => typeof s === 'string' && s.trim().length > 0)
        : [];
    }
    // Fallback to in-memory session index
    return Array.from(memoryFolderIndex);
  } catch {
    try {
      return Array.from(memoryFolderIndex);
    } catch {
      return [];
    }
  }
}

function writeFolderIndex(list: string[]) {
  try {
    const unique = Array.from(new Set(list.map((s) => String(s))));
    if (hasLocalStorage()) {
      window.localStorage.setItem(FOLDER_INDEX_KEY, JSON.stringify(unique));
    } else {
      memoryFolderIndex.clear();
      unique.forEach((s) => memoryFolderIndex.add(s));
    }
  } catch {
    // ignore quota or serialization errors
  }
}

interface UploadResponse {
  success: boolean;
  uploaded: Array<{
    id: string;
    filename: string;
    url: string;
    size: number;
  }>;
  errors: string[];
}

interface FoldersResponse {
  folders: FolderMetadata[];
}

interface ImagesResponse {
  images: ImageMetadata[];
  folder: FolderMetadata;
}

class ImageApiClient {
  private baseUrl: string;
  private storage: LocalImageStorage;
  private preferLocal: boolean;

  constructor() {
    this.baseUrl = this.resolveBaseUrl();
    this.storage = new LocalImageStorage();
    this.preferLocal = this.resolvePreferLocal();
  }

  private resolveBaseUrl(): string {
    // Prefer Vite env var if provided
    try {
      const viteUrl = (import.meta as any)?.env?.VITE_API_URL as string | undefined;
      if (viteUrl) return viteUrl.replace(/\/$/, '');
    } catch {}
    // CRA-style env fallback if present (guarded to avoid ReferenceError in Vite)
    const fromEnv = (globalThis as any)?.process?.env?.REACT_APP_API_URL as string | undefined;
    if (fromEnv) return fromEnv.replace(/\/$/, '');
    // Default: use relative '/api' via Vite proxy to avoid CORS in dev
    return '';
  }

  private resolvePreferLocal(): boolean {
    try {
      const flag = (import.meta as any)?.env?.VITE_PREFER_LOCAL;
      if (flag === 'false' || flag === '0') return false;
      if (flag === 'true' || flag === '1') return true;
    } catch {}
    // Prefer local by default during Phase 1 (upload endpoint is placeholder)
    return true;
  }

  // Check if we should use local storage or remote API
  private shouldUseLocalStorage(): boolean {
    return this.preferLocal || (typeof navigator !== 'undefined' && !navigator.onLine);
  }

  async uploadImages(files: File[], folder: string): Promise<UploadResponse> {
    if (this.shouldUseLocalStorage()) {
      // Use local storage
      const uploaded = [];
      const errors = [];
      // Ensure folder exists in local index
      const idx = readFolderIndex();
      if (!idx.includes(folder)) {
        idx.push(folder);
        writeFolderIndex(idx);
      }

      for (const file of files) {
        try {
          const url = await this.storage.uploadImage(file, folder);
          uploaded.push({
            id: `${folder}_${Date.now()}_${file.name}`,
            filename: file.name,
            url,
            size: file.size
          });
        } catch (error) {
          errors.push(`Failed to upload ${file.name}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }

      return {
        success: errors.length === 0,
        uploaded,
        errors
      };
    }

    // Use remote API
    const formData = new FormData();
    formData.append('folder', folder);
    files.forEach(file => formData.append('files', file));

    const response = await fetch(`${this.baseUrl}/api/images/upload`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      throw new Error(`Upload failed: ${response.statusText}`);
    }

    return response.json();
  }

  async getFolders(): Promise<FolderMetadata[]> {
    if (this.shouldUseLocalStorage()) {
      const discovered = await this.storage.listFolders();
      const indexed = readFolderIndex();
      const folderNames = Array.from(new Set([...(discovered || []), ...(indexed || [])]));
      const folders: FolderMetadata[] = [];

      for (const folderName of folderNames) {
        const images = await this.storage.getImagesInFolder(folderName);
        folders.push({
          id: folderName,
          name: folderName,
          imageCount: images.length,
          lastUsed: images.length > 0 ? images[0].uploadDate : new Date(0),
          priority: 0
        });
      }

      return folders.sort((a, b) => b.lastUsed.getTime() - a.lastUsed.getTime());
    }

    const response = await fetch(`${this.baseUrl}/api/images/folders`);
    if (!response.ok) {
      throw new Error(`Failed to fetch folders: ${response.statusText}`);
    }

    const data: FoldersResponse = await response.json();
    // Normalize dates coming from JSON
    const folders = (data.folders || []).map((f: any) => ({
      ...f,
      lastUsed: new Date(f.lastUsed),
    }));
    return folders;
  }

  async getImagesInFolder(folder: string): Promise<{ images: ImageMetadata[]; folder: FolderMetadata }> {
    if (this.shouldUseLocalStorage()) {
      const images = await this.storage.getImagesInFolder(folder);
      const folderMetadata: FolderMetadata = {
        id: folder,
        name: folder,
        imageCount: images.length,
        lastUsed: images.length > 0 ? images[0].uploadDate : new Date(),
        priority: 0
      };

      return { images, folder: folderMetadata };
    }

    const response = await fetch(`${this.baseUrl}/api/images/${encodeURIComponent(folder)}`);
    if (!response.ok) {
      throw new Error(`Failed to fetch images: ${response.statusText}`);
    }

    const data: ImagesResponse = await response.json();
    // Normalize dates coming from JSON
    const images = (data.images || []).map((img: any) => ({
      ...img,
      uploadDate: new Date(img.uploadDate),
    }));
    const folderMeta: FolderMetadata = {
      ...data.folder,
      lastUsed: new Date((data.folder as any).lastUsed),
    };
    return { images, folder: folderMeta };
  }

  async deleteImage(imageId: string): Promise<void> {
    if (this.shouldUseLocalStorage()) {
      await this.storage.deleteImage(imageId);
      return;
    }

    const response = await fetch(`${this.baseUrl}/api/images/${imageId}`, {
      method: 'DELETE'
    });

    if (!response.ok) {
      throw new Error(`Failed to delete image: ${response.statusText}`);
    }
  }

  // Explicitly create a folder (local index; remote API optional)
  async createFolder(folder: string): Promise<void> {
    if (!folder || !folder.trim()) return;
    if (this.shouldUseLocalStorage()) {
      const idx = readFolderIndex();
      if (!idx.includes(folder)) {
        idx.push(folder);
        writeFolderIndex(idx);
      }
      return;
    }

    // Optional remote call (best-effort)
    try {
      await fetch(`${this.baseUrl}/api/images/folders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: folder })
      });
    } catch {
      // ignore if not implemented
    }
  }

  // Get storage information
  getStorageInfo() {
    try {
      if (this.shouldUseLocalStorage()) {
        return this.storage.getStorageQuota();
      }
      // For remote storage, return placeholder
      return { used: 0, available: 2 * 1024 * 1024 * 1024 }; // 2GB for Fly.io
    } catch {
      return { used: 0, available: 0 };
    }
  }

  // Sync local images to remote storage when coming back online
  async syncToRemote(): Promise<void> {
    if (!navigator.onLine || !this.baseUrl) return;

    const folders = await this.storage.listFolders();

    for (const folder of folders) {
      const images = await this.storage.getImagesInFolder(folder);

      for (const image of images) {
        if (image.url.startsWith('local://') || image.url.startsWith('data:')) {
          try {
            // Convert local/data URL image to File and upload to remote
            const blob = await this.storage.getImage(image.url);
            const file = new File([blob], image.filename, { type: 'image/jpeg' });

            await this.uploadImages([file], folder);

            // Remove from local storage after successful upload
            await this.storage.deleteImage(image.id);
          } catch (error) {
            console.warn(`Failed to sync image ${image.filename}:`, error);
          }
        }
      }
    }
  }
}

export const imageApi = new ImageApiClient();

// Auto-sync when coming back online
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    imageApi.syncToRemote();
  });
}