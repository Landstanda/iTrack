import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Upload, X, Image as ImageIcon, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { imageApi } from "@/api/imageApi";
import { hasLocalStorage } from "@/utils/imageStorage";

interface ImageUploaderProps {
  folder: string;
  onUploadComplete: (uploadedImages: any[]) => void;
  className?: string;
}

interface UploadState {
  files: File[];
  uploading: boolean;
  progress: number;
  error?: string;
}

export const ImageUploader = ({
  folder,
  onUploadComplete,
  className
}: ImageUploaderProps) => {
  const [uploadState, setUploadState] = useState<UploadState>({
    files: [],
    uploading: false,
    progress: 0
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.target.files || []);

    // Filter for image files only
    const imageFiles = selectedFiles.filter(file =>
      file.type.startsWith('image/')
    );

    if (imageFiles.length !== selectedFiles.length) {
      setUploadState(prev => ({
        ...prev,
        error: 'Only image files are allowed'
      }));
    }

    setUploadState(prev => ({
      ...prev,
      files: [...prev.files, ...imageFiles],
      error: undefined
    }));

    // Clear the input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeFile = (index: number) => {
    setUploadState(prev => ({
      ...prev,
      files: prev.files.filter((_, i) => i !== index)
    }));
  };

  const handleUpload = async () => {
    if (uploadState.files.length === 0) return;

    setUploadState(prev => ({
      ...prev,
      uploading: true,
      progress: 0,
      error: undefined
    }));

    try {
      // Simulate progress for better UX
      const progressInterval = setInterval(() => {
        setUploadState(prev => ({
          ...prev,
          progress: Math.min(prev.progress + 10, 90)
        }));
      }, 200);

      const response = await imageApi.uploadImages(uploadState.files, folder);

      clearInterval(progressInterval);
      setUploadState(prev => ({
        ...prev,
        uploading: false,
        progress: 100
      }));

      if (response.success) {
        onUploadComplete(response.uploaded);
        setUploadState({
          files: [],
          uploading: false,
          progress: 0
        });
      } else {
        setUploadState(prev => ({
          ...prev,
          uploading: false,
          progress: 0,
          error: response.errors.join(', ')
        }));
      }
    } catch (error) {
      setUploadState(prev => ({
        ...prev,
        uploading: false,
        progress: 0,
        error: error instanceof Error ? error.message : 'Upload failed'
      }));
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <Card className={cn("", className)}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Upload className="w-5 h-5" />
          Upload Images
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* File Input */}
        <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-6 text-center">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            onChange={handleFileSelect}
            className="hidden"
            disabled={uploadState.uploading}
          />

          <div className="space-y-2">
            <ImageIcon className="w-8 h-8 mx-auto text-muted-foreground" />
            <div>
              <p className="text-sm text-muted-foreground">
                Drop images here or{' '}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-primary hover:underline"
                  disabled={uploadState.uploading}
                >
                  browse
                </button>
              </p>
              <p className="text-xs text-muted-foreground">
                Supports JPG, PNG, GIF, WebP
              </p>
            </div>
          </div>
        </div>

        {/* Selected Files */}
        {uploadState.files.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Selected Files</h4>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {uploadState.files.map((file, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between p-2 bg-muted rounded-lg"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <ImageIcon className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                    <span className="text-sm truncate">{file.name}</span>
                    <Badge variant="outline" className="text-xs">
                      {formatFileSize(file.size)}
                    </Badge>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeFile(index)}
                    disabled={uploadState.uploading}
                    className="flex-shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Upload Progress */}
        {uploadState.uploading && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span>Uploading...</span>
              <span>{uploadState.progress}%</span>
            </div>
            <Progress value={uploadState.progress} className="w-full" />
          </div>
        )}

        {/* Error Message */}
        {uploadState.error && (
          <div className="flex items-center gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
            <AlertCircle className="w-4 h-4 text-destructive" />
            <p className="text-sm text-destructive">{uploadState.error}</p>
          </div>
        )}

        {/* Upload Button */}
        {uploadState.files.length > 0 && (
          <Button
            onClick={handleUpload}
            disabled={uploadState.uploading}
            className="w-full"
          >
            {uploadState.uploading ? 'Uploading...' : `Upload ${uploadState.files.length} Image${uploadState.files.length > 1 ? 's' : ''}`}
          </Button>
        )}

        {/* Storage Info */}
        <div className="text-xs text-muted-foreground text-center">
          {(() => {
            try {
              const storage = imageApi.getStorageInfo();
              return `Storage: ${formatFileSize(storage.used)} used of ${formatFileSize(storage.available)} available`;
            } catch {
              return 'Storage information unavailable';
            }
          })()}
        </div>

        {!hasLocalStorage() && (
          <div className="text-[11px] text-amber-600 text-center mt-1">
            Persistent storage is disabled in this browser; images will be kept for this session only.
          </div>
        )}
      </CardContent>
    </Card>
  );
};