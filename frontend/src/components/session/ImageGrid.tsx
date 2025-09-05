import { useState, useEffect, useRef } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ImageMetadata, GridConfig, DwellState } from "@/types/imageTypes";

interface ImageGridProps {
  images: ImageMetadata[];
  gridConfig: GridConfig;
  onImageSelected: (imageId: string) => void;
  currentGazeTarget?: string | null;
  dwellState?: DwellState;
  className?: string;
  showLabels?: boolean;
  hideHeader?: boolean;
  hideInstructions?: boolean;
  squareTiles?: boolean;
  compact?: boolean;
}

export const ImageGrid = ({
  images,
  gridConfig,
  onImageSelected,
  currentGazeTarget,
  dwellState,
  className,
  showLabels = true,
  hideHeader = false,
  hideInstructions = false,
  squareTiles = true,
  compact = false,
}: ImageGridProps) => {
  const [loadedImages, setLoadedImages] = useState<Set<string>>(new Set());
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());

  // Handle image load success
  const handleImageLoad = (imageId: string) => {
    setLoadedImages((prev: Set<string>) => new Set([...prev, imageId]));
  };

  // Handle image load failure
  const handleImageError = (imageId: string) => {
    setFailedImages((prev: Set<string>) => new Set([...prev, imageId]));
  };

  // Handle manual image selection (for testing)
  const handleImageClick = (imageId: string) => {
    onImageSelected(imageId);
  };

  // Calculate grid layout
  const gridStyle = {
    display: 'grid',
    gridTemplateColumns: `repeat(${gridConfig.columns}, 1fr)`,
    gap: `${gridConfig.gap}px`,
    width: '100%',
    height: '100%',
    minHeight: '100%'
  };

  return (
    <div className={cn(compact ? "space-y-1" : "space-y-4", className)}>
      {!hideHeader && (
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-foreground">Image Selection</h2>
          <Badge variant="outline" className="text-xs">
            {images.length} Images • {gridConfig.columns}×{gridConfig.rows}
          </Badge>
        </div>
      )}

      <div style={gridStyle}>
        {images.map((image) => {
          const isGazedAt = currentGazeTarget === image.id;
          const isSelected = dwellState?.targetId === image.id;
          const dwellProgress = isSelected ? dwellState.dwellProgress : 0;
          const isLoaded = loadedImages.has(image.id);
          const hasFailed = failedImages.has(image.id);
          const isText = image.url?.startsWith('text://');
          const textLabel = isText ? decodeURIComponent(image.url.replace('text://','')) : image.filename;

          return (
            <Card
              key={image.id}
              className={cn(
                "relative cursor-pointer transition-all duration-300 overflow-hidden",
                "hover:shadow-warm hover:scale-[1.02]",
                {
                  "ring-2 ring-primary ring-offset-2 bg-primary/5 shadow-warm": isGazedAt,
                  "ring-2 ring-green-500 ring-offset-2 bg-green-500/5 shadow-warm": isSelected,
                  "hover:bg-accent/50": !isGazedAt && !isSelected
                }
              )}
              onClick={() => handleImageClick(image.id)}
              style={{
                minHeight: `${gridConfig.minTileSize}px`,
                aspectRatio: squareTiles ? '1' : 'auto',
                height: squareTiles ? undefined : `${gridConfig.minTileSize}px`
              }}
            >
              <CardContent className={cn(compact ? "p-1" : "p-2", "h-full flex flex-col items-center justify-center relative")}>
                {/* Image or Text Tile */}
                <div className="relative w-full h-full flex items-center justify-center">
                  {!isText ? (
                    !hasFailed ? (
                      <img
                        src={image.url}
                        alt={textLabel}
                        className={cn(
                          squareTiles
                            ? "max-w-full max-h-full object-contain transition-opacity duration-300"
                            : "w-full h-full object-cover transition-opacity duration-300",
                          {
                            "opacity-100": isLoaded,
                            "opacity-0": !isLoaded
                          }
                        )}
                        onLoad={() => handleImageLoad(image.id)}
                        onError={() => handleImageError(image.id)}
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-12 h-12 bg-muted rounded-full flex items-center justify-center">
                        <span className="text-xs text-muted-foreground">!</span>
                      </div>
                    )
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-2">
                      <div className={cn(
                        "w-full h-full rounded-md flex items-center justify-center text-center px-2",
                        "bg-background/70 border border-border/50",
                        "text-foreground text-lg sm:text-xl font-semibold"
                      )}>
                        <span className="truncate">{textLabel}</span>
                      </div>
                    </div>
                  )}
 
                  {/* Loading placeholder for images only */}
                  {!isText && !isLoaded && !hasFailed && (
                    <div className="absolute inset-0 bg-muted animate-pulse rounded-lg" />
                  )}
                </div>

                {/* Dwell Progress Ring */}
                {isSelected && dwellProgress > 0 && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <svg
                      className="absolute inset-0 w-full h-full"
                      viewBox="0 0 100 100"
                    >
                      <circle
                        cx="50"
                        cy="50"
                        r="45"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="4"
                        className="text-primary/20"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="45"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="4"
                        strokeDasharray={`${2 * Math.PI * 45}`}
                        strokeDashoffset={`${2 * Math.PI * 45 * (1 - dwellProgress)}`}
                        strokeLinecap="round"
                        className="text-primary transition-all duration-100"
                        transform="rotate(-90 50 50)"
                      />
                    </svg>
                  </div>
                )}

                {/* Status indicators */}
                <div className="absolute top-1 right-1 flex gap-1">
                  {isGazedAt && (
                    <Badge className="bg-primary text-primary-foreground text-xs px-1 py-0">
                      Gazing
                    </Badge>
                  )}
                  {isSelected && (
                    <Badge className="bg-green-500 text-white text-xs px-1 py-0">
                      Selecting
                    </Badge>
                  )}
                </div>

                {/* Tile info */}
                {showLabels && (
                  <div className="absolute bottom-1 left-1 right-1">
                    <p className="text-xs text-muted-foreground truncate text-center bg-background/80 rounded px-1">
                      {textLabel}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {images.length === 0 && (
        <div className="text-center py-8">
          <p className="text-muted-foreground">No images available</p>
          <p className="text-sm text-muted-foreground mt-2">
            Add images through the parent setup to get started
          </p>
        </div>
      )}

      {!hideInstructions && (
        <div className="text-center">
          <p className="text-sm text-muted-foreground">
            Look at an image to select it • Click to test selection
          </p>
        </div>
      )}
    </div>
  );
};