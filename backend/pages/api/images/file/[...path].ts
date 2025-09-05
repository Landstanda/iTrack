import { NextApiRequest, NextApiResponse } from 'next';
import fs from 'fs';
import path from 'path';
import { applyCors } from '../../../../utils/cors';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  // CORS preflight and headers
  if (applyCors(req, res)) return;

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { path: filePath } = req.query;

    if (!filePath || !Array.isArray(filePath)) {
      return res.status(400).json({ error: 'Invalid path' });
    }

    const [folder, ...fileParts] = filePath;
    const filename = fileParts.join('/');
    const imagesDir = process.env.FLY_IMAGE_VOLUME_PATH || '/app/images';
    const fullPath = path.join(imagesDir, folder, filename);

    // Security check - ensure path is within images directory
    const resolvedPath = path.resolve(fullPath);
    const resolvedImagesDir = path.resolve(imagesDir);

    if (!resolvedPath.startsWith(resolvedImagesDir)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'File not found' });
    }

    const stat = fs.statSync(fullPath);

    // Set appropriate headers
    res.setHeader('Content-Type', getContentType(filename));
    res.setHeader('Content-Length', stat.size);
    res.setHeader('Cache-Control', 'public, max-age=31536000'); // Cache for 1 year

    // Stream the file
    const fileStream = fs.createReadStream(fullPath);
    fileStream.pipe(res);
  } catch (error) {
    console.error('File serving error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

function getContentType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  const contentTypes: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.webp': 'image/webp'
  };

  return contentTypes[ext] || 'application/octet-stream';
}