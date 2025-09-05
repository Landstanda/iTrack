import { NextApiRequest, NextApiResponse } from 'next';
import fs from 'fs';
import path from 'path';

interface ImageMetadata {
  id: string;
  filename: string;
  url: string;
  priority: number;
  uploadDate: Date;
  size: number;
}

interface FolderMetadata {
  id: string;
  name: string;
  imageCount: number;
  lastUsed: Date;
  priority: number;
}

interface ImagesResponse {
  images: ImageMetadata[];
  folder: FolderMetadata;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ImagesResponse | { error: string }>
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { folder } = req.query as { folder: string };

    if (!folder) {
      return res.status(400).json({ error: 'Folder parameter required' });
    }

    const imagesDir = process.env.FLY_IMAGE_VOLUME_PATH || '/app/images';
    const folderPath = path.join(imagesDir, folder);

    if (!fs.existsSync(folderPath)) {
      return res.status(404).json({ error: 'Folder not found' });
    }

    const stat = fs.statSync(folderPath);
    const files = fs.readdirSync(folderPath);

    const images: ImageMetadata[] = [];
    const imageExtensions = /\.(jpg|jpeg|png|gif|webp)$/i;

    for (const file of files) {
      if (imageExtensions.test(file)) {
        const filePath = path.join(folderPath, file);
        const fileStat = fs.statSync(filePath);

        // Extract ID from filename (format: id_filename.ext)
        const parts = file.split('_');
        const id = parts.length > 1 ? parts[0] : file;

        images.push({
          id,
          filename: file,
          url: `/api/images/file/${folder}/${file}`,
          priority: 0, // Could be stored in metadata
          uploadDate: fileStat.birthtime,
          size: fileStat.size
        });
      }
    }

    // Sort by upload date (newest first)
    images.sort((a, b) => b.uploadDate.getTime() - a.uploadDate.getTime());

    const folderMetadata: FolderMetadata = {
      id: folder,
      name: folder,
      imageCount: images.length,
      lastUsed: stat.mtime,
      priority: 0
    };

    res.status(200).json({
      images,
      folder: folderMetadata
    });
  } catch (error) {
    console.error('Images error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}