import { useEffect, useMemo, useState } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ImageGrid } from "@/components/session/ImageGrid";
import { useGazeSelection } from "@/hooks/useGazeSelection";
import { useIsMobile } from "@/hooks/use-mobile";
import type { ImageMetadata, GridConfig, DwellConfig } from "@/types/imageTypes";
import { Home, Play, Square, RefreshCcw, Map as MapIcon } from "lucide-react";
import { imageApi } from "@/api/imageApi";

type SessionConfig = {
  images: ImageMetadata[];
  gridConfig: GridConfig;
  dwellConfig: DwellConfig;
  folder: string;
};

function normalizeConfig(raw: any | null): SessionConfig | null {
  if (!raw) return null;
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    const images: ImageMetadata[] = (parsed.images || []).map((img: any) => ({
      ...img,
      uploadDate: new Date(img.uploadDate),
    }));
    const gridConfig: GridConfig = parsed.gridConfig;
    const dwellConfig: DwellConfig = parsed.dwellConfig;
    const folder: string = parsed.folder;
    if (!gridConfig || !dwellConfig || !folder) return null;
    return { images, gridConfig, dwellConfig, folder };
  } catch {
    return null;
  }
}

const ImageSession = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tracking, setTracking] = useState(false);
  const [mobileShowLabels, setMobileShowLabels] = useState(false);

  const config: SessionConfig | null = useMemo(() => {
    const rawParam = params.get("config");
    const fromParam = normalizeConfig(rawParam);
    if (fromParam) return fromParam;
    try {
      const stored = sessionStorage.getItem("session-config");
      return normalizeConfig(stored);
    } catch {
      return null;
    }
  }, [params]);

  useEffect(() => {
    if (!config) {
      // If no config, send user back to setup
      navigate("/setup", { replace: true });
    }
  }, [config, navigate]);

  const [images, setImages] = useState<ImageMetadata[]>(config?.images ?? []);
  const gridConfig = config?.gridConfig ?? { columns: 3, rows: 2, minTileSize: 88, gap: 16 };
  const dwellConfig = config?.dwellConfig ?? {
    minDwellTime: 1.5,
    entryRadius: 20,
    exitRadius: 30,
    smoothingWindow: 250,
    confidenceThreshold: 0.3,
    cooldownPeriod: 1000,
  };

  // If we navigated with an empty images payload, load folder images here.
  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!config) return;
      if (images.length === 0) {
        try {
          const { images: imgs } = await imageApi.getImagesInFolder(config.folder);
          if (!cancelled) setImages(imgs);
        } catch (e) {
          console.warn("Failed to load images for folder:", config.folder, e);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [config, images.length]);

  // Compute a mobile-optimized grid that fills most of the screen with tiles
  const computedGrid: GridConfig = useMemo(() => {
    if (!isMobile) return gridConfig;

    const gap = 8;
    // Clamp to phone rules: only 1 or 2
    let cols = Math.min(2, Math.max(1, gridConfig.columns));
    let rows = Math.min(2, Math.max(1, gridConfig.rows));

    // Auto-fit by image count (phones): make tiles as big as possible
    if (images.length <= 1) {
      cols = 1; rows = 1;
    } else if (images.length === 2) {
      cols = 2; rows = 1;
    } else if (images.length <= 4) {
      cols = Math.max(cols, 2);
      rows = Math.max(rows, 2);
    }

    const vw = Math.max(320, typeof window !== "undefined" ? window.innerWidth : 360);
    const vh = Math.max(480, typeof window !== "undefined" ? window.innerHeight : 640);
    const padding = 16; // safe padding
    const reservedTop = 56 + 16; // controls + spacing

    const tileW = (vw - padding * 2 - gap * (cols - 1)) / cols;
    const tileH = (vh - reservedTop - padding * 2 - gap * (rows - 1)) / rows;
    const tile = Math.floor(Math.min(tileW, tileH));

    return { columns: cols, rows, minTileSize: Math.max(tile, 96), gap };
  }, [isMobile, gridConfig, images.length]);

  // Use the same grid that we render with for selection bounds
  const activeGrid = isMobile ? computedGrid : gridConfig;

  const { currentGazeTarget, dwellState, resetDwell } = useGazeSelection({
    images,
    gridConfig: activeGrid,
    dwellConfig,
    onImageSelected: (imageId: string) => {
      setSelectedId(imageId);
      // No TTS on selection per spec; UI only
    },
    enabled: tracking,
  });

  if (!config) {
    return null;
  }

  // Ensure WebGazer video element is ready (non-zero dimensions) before enabling tracking
  async function ensureWebGazerReady(): Promise<boolean> {
    try {
      const mod: any = await import('webgazer');
      const wg: any = (window as any).webgazer || mod?.default || mod;
      if (!wg) return false;

      // Hide overlays (best effort)
      try { wg.showVideo?.(false); } catch {}
      try { wg.showGazeDot?.(false); } catch {}
      try { wg.showPredictionPoints?.(false); } catch {}

      // Warm-up permission quickly (no-op if already granted)
      try {
        await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      } catch {}

      // Begin if not already started
      try { await wg.begin(); } catch {}

      // Wait up to ~3s for the hidden video to have valid dimensions
      const ok = await new Promise<boolean>((resolve) => {
        const deadline = performance.now() + 3000;
        const check = () => {
          const v = document.getElementById('webgazerVideoFeed') as HTMLVideoElement | null;
          if (v && v.videoWidth > 0 && v.videoHeight > 0) return resolve(true);
          if (performance.now() > deadline) return resolve(false);
          requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      });

      return ok;
    } catch {
      return false;
    }
  }

  const refreshImages = async () => {
    if (!config) return;
    try {
      const { images: imgs } = await imageApi.getImagesInFolder(config.folder);
      setImages(imgs);
    } catch (e) {
      console.warn("Refresh failed:", e);
    }
  };

  // MOBILE-OPTIMIZED LAYOUT: 90% images, discreet controls
  if (isMobile) {
    return (
      <div className="h-screen w-screen overflow-hidden bg-background">
        {/* Floating control bars */}
        <div className="absolute top-2 left-2 z-20 flex gap-2">
          <Link to="/">
            <Button variant="outline" size="sm" className="h-9 w-9 p-0" aria-label="Home">
              <Home className="w-4 h-4" />
            </Button>
          </Link>
        </div>
        <div className="absolute top-2 right-2 z-20 flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-9 w-9 p-0"
            onClick={refreshImages}
            aria-label="Refresh"
          >
            <RefreshCcw className="w-4 h-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className={`h-9 w-9 p-0 ${mobileShowLabels ? "bg-primary/10" : ""}`}
            onClick={() => setMobileShowLabels((v) => !v)}
            aria-label="Toggle labels"
            title="Toggle labels"
          >
            <MapIcon className="w-4 h-4" />
          </Button>
          <Button
            size="sm"
            className="h-9 px-3"
            variant={tracking ? "destructive" : "default"}
            onClick={async () => {
              if (tracking) {
                setTracking(false);
                resetDwell();
              } else {
                const ready = await ensureWebGazerReady();
                if (ready) {
                  setTracking(true);
                } else {
                  console.warn('WebGazer video not ready; start aborted');
                }
              }
            }}
            aria-label={tracking ? "Stop Tracking" : "Start Tracking"}
          >
            {tracking ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </Button>
        </div>

        {/* Grid fills the screen below controls */}
        <div className="pt-12 h-full w-full px-2">
          <div className="h-full w-full">
            <ImageGrid
              images={images}
              gridConfig={activeGrid}
              currentGazeTarget={currentGazeTarget}
              dwellState={dwellState}
              onImageSelected={(id) => setSelectedId(id)}
              showLabels={mobileShowLabels}
              hideHeader
              hideInstructions
              squareTiles={false}
              compact
            />
          </div>
        </div>
      </div>
    );
  }

  // DESKTOP/TABLET LAYOUT: existing, with lighter chrome
  return (
    <div className="min-h-screen bg-gradient-gentle">
      <main className="p-4 md:p-6 lg:p-8 max-w-6xl mx-auto space-y-4 md:space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/">
              <Button variant="outline" size="sm" className="gap-2">
                <Home className="w-4 h-4" /> Home
              </Button>
            </Link>
            <h1 className="text-xl md:text-2xl font-bold text-foreground">Session: {config.folder}</h1>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="outline">
              {images.length} images • {gridConfig.columns}×{gridConfig.rows}
            </Badge>
            <Button variant="outline" size="sm" onClick={refreshImages} className="gap-2">
              <RefreshCcw className="w-4 h-4" /> Refresh
            </Button>
            <Button
              size="sm"
              variant={tracking ? "destructive" : "default"}
              onClick={async () => {
                if (tracking) {
                  setTracking(false);
                  resetDwell();
                } else {
                  const ready = await ensureWebGazerReady();
                  if (ready) {
                    setTracking(true);
                  } else {
                    console.warn('WebGazer video not ready; start aborted');
                  }
                }
              }}
              className="gap-2"
            >
              {tracking ? (
                <>
                  <Square className="w-4 h-4" /> Stop
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" /> Start
                </>
              )}
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Gaze Image Grid</CardTitle>
          </CardHeader>
          <CardContent>
            <ImageGrid
              images={images}
              gridConfig={gridConfig}
              currentGazeTarget={currentGazeTarget}
              dwellState={dwellState}
              onImageSelected={(id) => setSelectedId(id)}
              showLabels
            />
            {selectedId && (
              <div className="mt-3 text-center">
                <Badge className="bg-green-600 text-white">
                  Selected: {images.find((i) => i.id === selectedId)?.filename ?? selectedId}
                </Badge>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default ImageSession;