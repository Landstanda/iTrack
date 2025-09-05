import type { ImageMetadata, StorageStrategy } from '@/types/imageTypes';

const LS_TEST_KEY = '__blink_speech_ls_test__';

export function hasLocalStorage(): boolean {
  try {
    const ls = window.localStorage;
    ls.setItem(LS_TEST_KEY, '1');
    ls.removeItem(LS_TEST_KEY);
    return true;
  } catch {
    return false;
  }
}

export class LocalImageStorage implements StorageStrategy {
  type: 'local' = 'local';
  private static memoryStore = new Map<string, string>();

  async uploadImage(file: File, folder: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        const key = `blink_speech_image_${folder}_${Date.now()}_${file.name}`;
        try {
          if (hasLocalStorage()) {
            window.localStorage.setItem(key, dataUrl);
          } else {
            // Fallback to in-memory session store (non-persistent)
            LocalImageStorage.memoryStore.set(key, dataUrl);
          }
          resolve(`local://${key}`);
        } catch (error) {
          // If localStorage write failed, fallback to in-memory session store
          try {
            LocalImageStorage.memoryStore.set(key, dataUrl);
            resolve(`local://${key}`);
          } catch {
            reject(new Error('Storage quota exceeded or storage not available'));
          }
        }
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async getImage(path: string): Promise<Blob> {
    if (path.startsWith('local://')) {
      const key = path.replace('local://', '');
      try {
        let dataUrl: string | null = null;
        if (hasLocalStorage()) {
          dataUrl = window.localStorage.getItem(key);
        }
        if (!dataUrl) {
          dataUrl = LocalImageStorage.memoryStore.get(key) || null;
        }
        if (!dataUrl) {
          throw new Error('Image not found in local storage');
        }
        const response = await fetch(dataUrl);
        return response.blob();
      } catch (e) {
        throw e instanceof Error ? e : new Error('Failed to read image');
      }
    }

    const response = await fetch(path);
    if (!response.ok) {
      throw new Error('Failed to fetch image');
    }
    return response.blob();
  }

  async listFolders(): Promise<string[]> {
    const folders = new Set<string>();
    // Scan persistent localStorage if available
    try {
      if (hasLocalStorage()) {
        for (let i = 0; i < window.localStorage.length; i++) {
          const key = window.localStorage.key(i);
          if (key?.startsWith('blink_speech_image_')) {
            const parts = key.split('_');
            if (parts.length >= 4) {
              const folder = parts.slice(3, -2).join('_');
              folders.add(folder);
            }
          }
        }
      }
    } catch {
      // ignore storage access errors
    }
    // Scan in-memory store (session fallback)
    for (const key of LocalImageStorage.memoryStore.keys()) {
      if (key.startsWith('blink_speech_image_')) {
        const parts = key.split('_');
        if (parts.length >= 4) {
          const folder = parts.slice(3, -2).join('_');
          folders.add(folder);
        }
      }
    }
    return Array.from(folders);
  }

  async getImagesInFolder(folder: string): Promise<ImageMetadata[]> {
    const images: ImageMetadata[] = [];

    // Collect from localStorage if available
    try {
      if (hasLocalStorage()) {
        for (let i = 0; i < window.localStorage.length; i++) {
          const key = window.localStorage.key(i);
          if (key?.startsWith(`blink_speech_image_${folder}_`)) {
            const dataUrl = window.localStorage.getItem(key);
            if (dataUrl) {
              const filename = key.replace(`blink_speech_image_${folder}_`, '');
              const timestamp = filename.split('_')[0];
              const actualFilename = filename.split('_').slice(1).join('_');
              images.push({
                id: `${folder}_${timestamp}_${actualFilename}`,
                filename: actualFilename,
                url: dataUrl,
                priority: 0,
                uploadDate: new Date(parseInt(timestamp)),
                size: this.getDataUrlSize(dataUrl)
              });
            }
          }
        }
      }
    } catch {
      // ignore storage access errors
    }

    // Collect from in-memory fallback
    for (const [key, dataUrl] of LocalImageStorage.memoryStore.entries()) {
      if (key.startsWith(`blink_speech_image_${folder}_`)) {
        const filename = key.replace(`blink_speech_image_${folder}_`, '');
        const timestamp = filename.split('_')[0];
        const actualFilename = filename.split('_').slice(1).join('_');
        images.push({
          id: `${folder}_${timestamp}_${actualFilename}`,
          filename: actualFilename,
          url: dataUrl,
          priority: 0,
          uploadDate: new Date(parseInt(timestamp)),
          size: this.getDataUrlSize(dataUrl)
        });
      }
    }

    return images.sort((a, b) => b.uploadDate.getTime() - a.uploadDate.getTime());
  }

  private getDataUrlSize(dataUrl: string): number {
    const base64 = dataUrl.split(',')[1];
    if (!base64) return 0;
    return Math.round((base64.length * 3) / 4);
  }

  async deleteImage(imageId: string): Promise<void> {
    // Remove from persistent localStorage if available
    try {
      if (hasLocalStorage()) {
        for (let i = 0; i < window.localStorage.length; i++) {
          const key = window.localStorage.key(i);
          if (key?.includes(imageId)) {
            window.localStorage.removeItem(key);
            break;
          }
        }
      }
    } catch {
      // ignore storage access errors
    }
    // Remove from in-memory store
    for (const key of Array.from(LocalImageStorage.memoryStore.keys())) {
      if (key.includes(imageId)) {
        LocalImageStorage.memoryStore.delete(key);
        break;
      }
    }
  }

  getStorageQuota(): { used: number; available: number } {
    let used = 0;
    // Try to count persistent localStorage
    try {
      if (hasLocalStorage()) {
        for (let i = 0; i < window.localStorage.length; i++) {
          const key = window.localStorage.key(i);
          if (key?.startsWith('blink_speech_image_')) {
            const value = window.localStorage.getItem(key);
            if (value) {
              used += key.length + value.length;
            }
          }
        }
        const available = Math.max(0, 5 * 1024 * 1024 - used);
        return { used, available };
      }
    } catch {
      // ignore and fall back to memory store accounting
    }
    // Memory store fallback (non-persistent; report unknown available as 0)
    for (const [key, value] of LocalImageStorage.memoryStore.entries()) {
      used += key.length + value.length;
    }
    return { used, available: 0 };
  }
}

// Factory function to get appropriate storage strategy
export function getStorageStrategy(type: 'fly' | 'cloudinary' | 'local' = 'local'): StorageStrategy {
  return new LocalImageStorage();
}

// Utility to check if we're online and can use remote storage
export function isOnline(): boolean {
  return navigator.onLine;
}

// Utility to get image from cache or fetch from network
export async function getCachedImage(url: string): Promise<string> {
  const cacheKey = `cache_${btoa(url)}`;

  if (hasLocalStorage()) {
    try {
      const cached = window.localStorage.getItem(cacheKey);
      if (cached) {
        return cached;
      }
    } catch {
      // ignore
    }
  }

  if (isOnline()) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        const blob = await response.blob();
        const reader = new FileReader();
        return new Promise((resolve) => {
          reader.onload = () => {
            const dataUrl = reader.result as string;
            if (hasLocalStorage()) {
              try {
                window.localStorage.setItem(cacheKey, dataUrl);
              } catch {
                // ignore quota errors
              }
            }
            resolve(dataUrl);
          };
          reader.readAsDataURL(blob);
        });
      }
    } catch (error) {
      console.warn('Failed to cache image:', error);
    }
  }

  throw new Error('Image not available offline');
}