export interface ImageMetadata {
  id: string;
  filename: string;
  url: string;
  priority: number;
  uploadDate: Date;
  size: number;
  width?: number;
  height?: number;
}

export interface FolderMetadata {
  id: string;
  name: string;
  imageCount: number;
  lastUsed: Date;
  priority: number;
}

export interface GridConfig {
  columns: number;
  rows: number;
  minTileSize: number; // in pixels
  gap: number; // in pixels
}

export interface DwellConfig {
  minDwellTime: number; // in seconds
  entryRadius: number; // in pixels
  exitRadius: number; // in pixels
  smoothingWindow: number; // in milliseconds
  confidenceThreshold: number;
  cooldownPeriod: number; // in milliseconds
}

export interface GazePoint {
  x: number;
  y: number;
  confidence: number;
  timestamp: number;
}

export interface DwellState {
  targetId: string | null;
  dwellProgress: number; // 0.0 to 1.0
  dwellStartTime: number;
  lastGazePoint: GazePoint;
}

export interface StorageStrategy {
  type: 'fly' | 'cloudinary' | 'local';
  uploadImage(file: File, folder: string): Promise<string>;
  getImage(path: string): Promise<Blob>;
  listFolders(): Promise<string[]>;
  getImagesInFolder(folder: string): Promise<ImageMetadata[]>;
}

export interface CloudinaryConfig {
  cloud_name: string;
  api_key: string;
  api_secret: string;
}