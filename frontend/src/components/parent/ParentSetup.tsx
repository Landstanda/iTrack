import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Settings, Play, Image as ImageIcon, Grid3X3, Clock, Eye } from "lucide-react";
import { cn } from "@/lib/utils";
import { FolderSelector } from "./FolderSelector";
import { ImageUploader } from "./ImageUploader";
import { imageApi } from "@/api/imageApi";
import type { ImageMetadata, GridConfig, DwellConfig } from "@/types/imageTypes";
import { useIsMobile } from "@/hooks/use-mobile";

interface ParentSetupProps {
  onSessionStart: (config: {
    images: ImageMetadata[];
    gridConfig: GridConfig;
    dwellConfig: DwellConfig;
    folder: string;
  }) => void;
  className?: string;
}

export const ParentSetup = ({ onSessionStart, className }: ParentSetupProps) => {
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [images, setImages] = useState<ImageMetadata[]>([]);
  const isMobile = useIsMobile();
  const [gridConfig, setGridConfig] = useState<GridConfig>({
    columns: 3,
    rows: 2,
    minTileSize: 88,
    gap: 16
  });
  const [dwellConfig, setDwellConfig] = useState<DwellConfig>({
    minDwellTime: 1.5,
    entryRadius: 20,
    exitRadius: 30,
    smoothingWindow: 250,
    confidenceThreshold: 0.3,
    cooldownPeriod: 1000
  });

  const [showAdvanced, setShowAdvanced] = useState(false);

  // Clamp grid options for phones: only 1 or 2, default to 2x1
  useEffect(() => {
    if (!isMobile) return;
    setGridConfig(prev => {
      let cols = Math.min(2, Math.max(1, prev.columns));
      let rows = Math.min(2, Math.max(1, prev.rows));
      // Nudge to a sensible default on phones
      if ((prev.columns === 3 && prev.rows === 2) || (cols === 2 && rows === 2 && images.length <= 2)) {
        cols = 2;
        rows = 1;
      }
      return { ...prev, columns: cols, rows };
    });
  }, [isMobile, images.length]);

  // Handle folder selection
  const handleFolderSelect = (folder: string) => {
    setSelectedFolder(folder);
  };

  // Handle images loaded from folder
  const handleImagesLoaded = (loadedImages: ImageMetadata[]) => {
    setImages(loadedImages);
  };

  // Handle image upload completion
  const handleUploadComplete = (uploadedImages: any[]) => {
    // Refresh images in current folder
    if (selectedFolder) {
      imageApi.getImagesInFolder(selectedFolder).then(({ images: updatedImages }) => {
        setImages(updatedImages);
      });
    }
  };

  // Handle grid configuration changes
  const handleGridChange = (type: 'columns' | 'rows', value: number) => {
    setGridConfig(prev => ({
      ...prev,
      [type]: value
    }));
  };

  // Handle dwell configuration changes
  const handleDwellChange = (key: keyof DwellConfig, value: number) => {
    setDwellConfig(prev => ({
      ...prev,
      [key]: value
    }));
  };

  // Start session
  const handleStartSession = () => {
    if (!selectedFolder || images.length === 0) {
      return;
    }

    // Pass minimal payload to avoid huge data URLs in navigation/storage.
    // Images will be fetched in the session page by folder.
    onSessionStart({
      images: [],
      gridConfig,
      dwellConfig,
      folder: selectedFolder
    });
  };

  // Calibrate first, then start session (saves config and navigates to /calibration)
  const handleCalibrateAndStart = () => {
    if (!selectedFolder || images.length === 0) {
      return;
    }
    try {
      sessionStorage.setItem('session-config', JSON.stringify({
        images: [],
        gridConfig,
        dwellConfig,
        folder: selectedFolder
      }));
    } catch {}
    window.location.href = '/calibration';
  };

  // Calculate total grid cells
  const totalCells = gridConfig.columns * gridConfig.rows;
  // Allow starting even if folder is currently empty; user may add images later,
  // or session page can guide them. Keep the grid size guard.
  const isValidSetup = !!selectedFolder && images.length <= totalCells;

  return (
    <div className={cn("space-y-6", className)}>
      <div className="text-center">
        <h1 className="text-3xl font-bold text-foreground mb-2">Parent Setup</h1>
        <p className="text-lg text-muted-foreground">
          Configure images and settings for your child's communication session
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Folder Selection */}
        <FolderSelector
          selectedFolder={selectedFolder}
          onFolderSelect={handleFolderSelect}
          onImagesLoaded={handleImagesLoaded}
        />

        {/* Image Upload */}
        {selectedFolder && (
          <ImageUploader
            folder={selectedFolder}
            onUploadComplete={handleUploadComplete}
          />
        )}
      </div>

      {/* Grid Configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Grid3X3 className="w-5 h-5" />
            Grid Configuration
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Columns</Label>
              <Select
                value={gridConfig.columns.toString()}
                onValueChange={(value) => handleGridChange('columns', parseInt(value))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {isMobile ? (
                    <>
                      <SelectItem value="1">1 Column</SelectItem>
                      <SelectItem value="2">2 Columns</SelectItem>
                    </>
                  ) : (
                    <>
                      <SelectItem value="2">2 Columns</SelectItem>
                      <SelectItem value="3">3 Columns</SelectItem>
                      <SelectItem value="4">4 Columns</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Rows</Label>
              <Select
                value={gridConfig.rows.toString()}
                onValueChange={(value) => handleGridChange('rows', parseInt(value))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {isMobile ? (
                    <>
                      <SelectItem value="1">1 Row</SelectItem>
                      <SelectItem value="2">2 Rows</SelectItem>
                    </>
                  ) : (
                    <>
                      <SelectItem value="2">2 Rows</SelectItem>
                      <SelectItem value="3">3 Rows</SelectItem>
                      <SelectItem value="4">4 Rows</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>Grid Size: {gridConfig.columns}×{gridConfig.rows} = {totalCells} cells</span>
            <Badge variant="outline">
              <ImageIcon className="w-3 h-3 mr-1" />
              {images.length} / {totalCells} images
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Dwell Time Configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5" />
            Dwell Time Settings
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Dwell Time: {dwellConfig.minDwellTime}s</Label>
            <Slider
              value={[dwellConfig.minDwellTime]}
              onValueChange={(vals: number[]) => handleDwellChange('minDwellTime', vals[0])}
              min={1.0}
              max={3.0}
              step={0.1}
              className="w-full"
            />
            <p className="text-xs text-muted-foreground">
              How long to look at an image before selecting it
            </p>
          </div>

          <Button
            variant="outline"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full"
          >
            <Settings className="w-4 h-4 mr-2" />
            {showAdvanced ? 'Hide' : 'Show'} Advanced Settings
          </Button>

          {showAdvanced && (
            <div className="space-y-4 pt-4 border-t">
              <div className="space-y-2">
                <Label>Confidence Threshold: {dwellConfig.confidenceThreshold}</Label>
                <Slider
                  value={[dwellConfig.confidenceThreshold]}
                  onValueChange={(vals: number[]) => handleDwellChange('confidenceThreshold', vals[0])}
                  min={0.1}
                  max={0.8}
                  step={0.1}
                  className="w-full"
                />
              </div>

              <div className="space-y-2">
                <Label>Cooldown Period: {dwellConfig.cooldownPeriod}ms</Label>
                <Slider
                  value={[dwellConfig.cooldownPeriod]}
                  onValueChange={(vals: number[]) => handleDwellChange('cooldownPeriod', vals[0])}
                  min={500}
                  max={2000}
                  step={100}
                  className="w-full"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Setup Summary */}
      <Card>
        <CardHeader>
          <CardTitle>Setup Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
            <div>
              <div className="text-2xl font-bold text-primary">
                {images.length}
              </div>
              <div className="text-sm text-muted-foreground">Images</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-primary">
                {gridConfig.columns}×{gridConfig.rows}
              </div>
              <div className="text-sm text-muted-foreground">Grid</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-primary">
                {dwellConfig.minDwellTime}s
              </div>
              <div className="text-sm text-muted-foreground">Dwell Time</div>
            </div>
            <div>
              <div className={cn(
                "text-2xl font-bold",
                isValidSetup ? "text-green-600" : "text-red-600"
              )}>
                {isValidSetup ? "✓" : "✗"}
              </div>
              <div className="text-sm text-muted-foreground">Ready</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Start Session Button */}
      <div className="text-center">
        <Button
          onClick={handleStartSession}
          disabled={!isValidSetup}
          size="lg"
          className="px-8 py-3 text-lg"
        >
          <Play className="w-5 h-5 mr-2" />
          Start Communication Session
        </Button>

        <Button
          onClick={handleCalibrateAndStart}
          disabled={!isValidSetup}
          size="lg"
          variant="outline"
          className="px-8 py-3 text-lg mt-3"
        >
          <Eye className="w-5 h-5 mr-2" />
          Calibrate then Start Session
        </Button>

        {!isValidSetup && (
          <p className="text-sm text-muted-foreground mt-2">
            {!selectedFolder
              ? "Select a folder to continue"
              : images.length === 0
              ? "Add images to the selected folder"
              : "Too many images for the selected grid size"
            }
          </p>
        )}
      </div>
    </div>
  );
};