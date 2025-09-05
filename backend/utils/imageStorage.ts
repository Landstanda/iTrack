import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import type { ImageMetadata, StorageStrategy } from '../types/imageTypes';

export class FlyImageStorage implements StorageStrategy {
  type: 'fly' = 'fly';
  private basePath: string;

  constructor() {
    this.basePath = process.env.FLY_IMAGE_VOLUME_PATH || '/app/images';
  }

  async uploadImage(file: File, folder: string): Promise<string> {
    const uploadDir = path.join(this.basePath, folder);

    // Ensure directory exists
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const fileId = uuidv4();
    const filename = `${fileId}_${file.name}`;
    const filePath = path.join(uploadDir, filename);

    // Convert File to Buffer (in real implementation, this would come from multipart form data)
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(filePath, buffer);

    return `/api/images/file/${folder}/${filename}`;
  }

  async getImage(imagePath: string): Promise<Blob> {
    const fullPath = path.join(this.basePath, imagePath);

    if (!fs.existsSync(fullPath)) {
      throw new Error('File not found');
    }

    const buffer = fs.readFileSync(fullPath);
    return new Blob([buffer]);
  }

  async listFolders(): Promise<string[]> {
    if (!fs.existsSync(this.basePath)) {
      return [];
    }

    return fs.readdirSync(this.basePath).filter(item => {
      const itemPath = path.join(this.basePath, item);
      return fs.statSync(itemPath).isDirectory();
    });
  }

  async getImagesInFolder(folder: string): Promise<ImageMetadata[]> {
    const folderPath = path.join(this.basePath, folder);

    if (!fs.existsSync(folderPath)) {
      return [];
    }

    const files = fs.readdirSync(folderPath);
    const images: ImageMetadata[] = [];
    const imageExtensions = /\.(jpg|jpeg|png|gif|webp)$/i;

    for (const file of files) {
      if (imageExtensions.test(file)) {
        const filePath = path.join(folderPath, file);
        const stat = fs.statSync(filePath);

        // Extract ID from filename
        const parts = file.split('_');
        const id = parts.length > 1 ? parts[0] : file;

        images.push({
          id,
          filename: file,
          url: `/api/images/file/${folder}/${file}`,
          priority: 0,
          uploadDate: stat.birthtime,
          size: stat.size
        });
      }
    }

    return images.sort((a, b) => b.uploadDate.getTime() - a.uploadDate.getTime());
  }
}

export class LocalStorageStrategy implements StorageStrategy {
  type: 'local' = 'local';

  async uploadImage(file: File, folder: string): Promise<string> {
    // Store in IndexedDB or localStorage
    const reader = new FileReader();
    return new Promise((resolve, reject) => {
      reader.onload = () => {
        const dataUrl = reader.result as string;
        localStorage.setItem(`image_${folder}_${file.name}`, dataUrl);
        resolve(dataUrl);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async getImage(path: string): Promise<Blob> {
    const dataUrl = localStorage.getItem(path);
    if (!dataUrl) {
      throw new Error('Image not found');
    }

    // Convert data URL to Blob
    const response = await fetch(dataUrl);
    return response.blob();
  }

  async listFolders(): Promise<string[]> {
    const folders = new Set<string>();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('image_')) {
        const parts = key.split('_');
        if (parts.length >= 2) {
          folders.add(parts[1]);
        }
      }
    }
    return Array.from(folders);
  }

  async getImagesInFolder(folder: string): Promise<ImageMetadata[]> {
    const images: ImageMetadata[] = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(`image_${folder}_`)) {
        const filename = key.replace(`image_${folder}_`, '');
        const dataUrl = localStorage.getItem(key);

        if (dataUrl) {
          images.push({
            id: filename,
            filename,
            url: dataUrl,
            priority: 0,
            uploadDate: new Date(),
            size: 0 // Not available for data URLs
          });
        }
      }
    }

    return images;
  }
}

export function getStorageStrategy(type: 'fly' | 'cloudinary' | 'local'): StorageStrategy {
  switch (type) {
    case 'fly':
      return new FlyImageStorage();
    case 'local':
      return new LocalStorageStrategy();
    default:
      throw new Error(`Unsupported storage type: ${type}`);
  }
}