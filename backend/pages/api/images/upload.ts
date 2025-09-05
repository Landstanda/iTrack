import { NextApiRequest, NextApiResponse } from 'next';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { applyCors } from '../../../utils/cors';

interface UploadRequest {
  folder: string;
  files: File[];
  priority?: number;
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

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<UploadResponse>
) {
  // CORS preflight and headers
  if (applyCors(req, res)) return;

  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      uploaded: [],
      errors: ['Method not allowed']
    });
  }

  try {
    const { folder, files, priority = 0 } = req.body as UploadRequest;

    if (!folder || !files || files.length === 0) {
      return res.status(400).json({
        success: false,
        uploaded: [],
        errors: ['Missing folder or files']
      });
    }

    const uploadDir = path.join(process.env.FLY_IMAGE_VOLUME_PATH || '/app/images', folder);

    // Ensure directory exists
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const uploaded: UploadResponse['uploaded'] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const fileId = uuidv4();
        const filename = `${fileId}_${file.name}`;
        const filePath = path.join(uploadDir, filename);

        // In a real implementation, you'd handle the file buffer from req.files
        // For now, this is a placeholder structure
        const fileBuffer = Buffer.from(''); // This would come from the multipart form data

        fs.writeFileSync(filePath, fileBuffer);

        uploaded.push({
          id: fileId,
          filename: file.name,
          url: `/api/images/file/${folder}/${filename}`,
          size: file.size
        });
      } catch (error: any) {
        errors.push(`Failed to upload ${file.name}: ${error.message}`);
      }
    }

    res.status(200).json({
      success: errors.length === 0,
      uploaded,
      errors
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      success: false,
      uploaded: [],
      errors: ['Internal server error']
    });
  }
}

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};