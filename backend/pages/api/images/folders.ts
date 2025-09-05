import { NextApiRequest, NextApiResponse } from 'next';
import fs from 'fs';
import path from 'path';
import { applyCors } from '../../../utils/cors';

interface FolderMetadata {
  id: string;
  name: string;
  imageCount: number;
  lastUsed: Date;
  priority: number;
}

interface FoldersResponse {
  folders: FolderMetadata[];
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<FoldersResponse | { error: string }>
) {
  // CORS preflight and headers
  if (applyCors(req, res)) return;

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const imagesDir = process.env.FLY_IMAGE_VOLUME_PATH || '/app/images';

    if (!fs.existsSync(imagesDir)) {
      return res.status(200).json({ folders: [] });
    }

    const folders: FolderMetadata[] = [];
    const items = fs.readdirSync(imagesDir);

    for (const item of items) {
      const itemPath = path.join(imagesDir, item);
      const stat = fs.statSync(itemPath);

      if (stat.isDirectory()) {
        // Count images in folder
        const imageFiles = fs.readdirSync(itemPath).filter(file =>
          /\.(jpg|jpeg|png|gif|webp)$/i.test(file)
        );

        folders.push({
          id: item,
          name: item,
          imageCount: imageFiles.length,
          lastUsed: stat.mtime,
          priority: 0 // Could be stored in a database
        });
      }
    }

    // Sort by last used date (most recent first)
    folders.sort((a, b) => b.lastUsed.getTime() - a.lastUsed.getTime());

    res.status(200).json({ folders });
  } catch (error) {
    console.error('Folders error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}