import { useState, useEffect, useRef, useCallback } from 'react';
import { getGazeDirection, getGazeConfidence, applyCalibrationTransform, loadCalibrationFromStorage } from '@/utils/gazeUtils';
import type { ImageMetadata, GridConfig, DwellConfig, GazePoint, DwellState } from '@/types/imageTypes';

interface UseGazeSelectionOptions {
  images: ImageMetadata[];
  gridConfig: GridConfig;
  dwellConfig: DwellConfig;
  onImageSelected: (imageId: string) => void;
  enabled: boolean;
}

interface ImageBounds {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function useGazeSelection({
  images,
  gridConfig,
  dwellConfig,
  onImageSelected,
  enabled
}: UseGazeSelectionOptions) {
  const [currentGazeTarget, setCurrentGazeTarget] = useState<string | null>(null);
  const [dwellState, setDwellState] = useState<DwellState>({
    targetId: null,
    dwellProgress: 0,
    dwellStartTime: 0,
    lastGazePoint: { x: 0, y: 0, confidence: 0, timestamp: 0 }
  });

  const gazeHistoryRef = useRef<GazePoint[]>([]);
  const lastSelectionTimeRef = useRef<number>(0);
  const animationFrameRef = useRef<number>();
  const imageBoundsRef = useRef<ImageBounds[]>([]);

  // Calculate image bounds based on grid layout
  const calculateImageBounds = useCallback((): ImageBounds[] => {
    const bounds: ImageBounds[] = [];
    const containerWidth = gridConfig.columns * gridConfig.minTileSize +
                          (gridConfig.columns - 1) * gridConfig.gap;
    const containerHeight = gridConfig.rows * gridConfig.minTileSize +
                           (gridConfig.rows - 1) * gridConfig.gap;

    images.forEach((image, index) => {
      const row = Math.floor(index / gridConfig.columns);
      const col = index % gridConfig.columns;

      if (row < gridConfig.rows && col < gridConfig.columns) {
        const x = col * (gridConfig.minTileSize + gridConfig.gap);
        const y = row * (gridConfig.minTileSize + gridConfig.gap);

        bounds.push({
          id: image.id,
          x,
          y,
          width: gridConfig.minTileSize,
          height: gridConfig.minTileSize
        });
      }
    });

    return bounds;
  }, [images, gridConfig]);

  // Update image bounds when images or grid config changes
  useEffect(() => {
    imageBoundsRef.current = calculateImageBounds();
  }, [calculateImageBounds]);

  // Check if a point is within an image's bounds
  const isPointInImage = useCallback((x: number, y: number, imageBounds: ImageBounds): boolean => {
    return x >= imageBounds.x &&
           x <= imageBounds.x + imageBounds.width &&
           y >= imageBounds.y &&
           y <= imageBounds.y + imageBounds.height;
  }, []);

  // Apply exponential weighted moving average smoothing
  const smoothGazePoint = useCallback((newPoint: GazePoint): GazePoint => {
    const history = gazeHistoryRef.current;
    const windowSize = dwellConfig.smoothingWindow;

    // Keep only recent points
    const recentHistory = history.filter(point =>
      newPoint.timestamp - point.timestamp <= windowSize
    );

    if (recentHistory.length === 0) {
      return newPoint;
    }

    // Calculate weighted average
    let totalWeight = 0;
    let weightedX = 0;
    let weightedY = 0;
    let weightedConfidence = 0;

    recentHistory.forEach((point, index) => {
      // More recent points have higher weight
      const age = newPoint.timestamp - point.timestamp;
      const weight = Math.exp(-age / (windowSize / 3)); // Exponential decay

      weightedX += point.x * weight;
      weightedY += point.y * weight;
      weightedConfidence += point.confidence * weight;
      totalWeight += weight;
    });

    return {
      x: weightedX / totalWeight,
      y: weightedY / totalWeight,
      confidence: weightedConfidence / totalWeight,
      timestamp: newPoint.timestamp
    };
  }, [dwellConfig.smoothingWindow]);

  // Find which image the gaze point is targeting
  const findGazeTarget = useCallback((smoothedPoint: GazePoint): string | null => {
    if (smoothedPoint.confidence < dwellConfig.confidenceThreshold) {
      return null;
    }

    for (const bounds of imageBoundsRef.current) {
      if (isPointInImage(smoothedPoint.x, smoothedPoint.y, bounds)) {
        return bounds.id;
      }
    }

    return null;
  }, [dwellConfig.confidenceThreshold, isPointInImage]);

  // Main gaze tracking loop
  const trackGaze = useCallback(() => {
    if (!enabled) return;

    // Get current gaze data
    const gazeData = getWebGazerData();
    if (!gazeData) {
      animationFrameRef.current = requestAnimationFrame(trackGaze);
      return;
    }

    const currentTime = performance.now();
    const newPoint: GazePoint = {
      x: gazeData.x,
      y: gazeData.y,
      confidence: gazeData.confidence,
      timestamp: currentTime
    };

    // Add to history
    gazeHistoryRef.current.push(newPoint);

    // Keep history manageable
    if (gazeHistoryRef.current.length > 100) {
      gazeHistoryRef.current = gazeHistoryRef.current.slice(-50);
    }

    // Apply smoothing
    const smoothedPoint = smoothGazePoint(newPoint);

    // Find current target
    const newTarget = findGazeTarget(smoothedPoint);

    setCurrentGazeTarget(newTarget);

    // Update dwell state
    setDwellState(prevState => {
      const now = performance.now();

      // Check cooldown
      if (now - lastSelectionTimeRef.current < dwellConfig.cooldownPeriod) {
        return {
          ...prevState,
          targetId: null,
          dwellProgress: 0,
          lastGazePoint: smoothedPoint
        };
      }

      // If target changed, reset dwell
      if (newTarget !== prevState.targetId) {
        return {
          targetId: newTarget,
          dwellProgress: 0,
          dwellStartTime: newTarget ? now : 0,
          lastGazePoint: smoothedPoint
        };
      }

      // If no target, reset
      if (!newTarget) {
        return {
          targetId: null,
          dwellProgress: 0,
          dwellStartTime: 0,
          lastGazePoint: smoothedPoint
        };
      }

      // Check if gaze is still within bounds (hysteresis)
      const currentBounds = imageBoundsRef.current.find(b => b.id === newTarget);
      if (!currentBounds) {
        return {
          targetId: null,
          dwellProgress: 0,
          dwellStartTime: 0,
          lastGazePoint: smoothedPoint
        };
      }

      // Use exit radius for hysteresis
      const inExitRadius = isPointInImage(
        smoothedPoint.x,
        smoothedPoint.y,
        {
          ...currentBounds,
          x: currentBounds.x - (dwellConfig.entryRadius - dwellConfig.exitRadius),
          y: currentBounds.y - (dwellConfig.entryRadius - dwellConfig.exitRadius),
          width: currentBounds.width + 2 * (dwellConfig.entryRadius - dwellConfig.exitRadius),
          height: currentBounds.height + 2 * (dwellConfig.entryRadius - dwellConfig.exitRadius)
        }
      );

      if (!inExitRadius) {
        return {
          targetId: null,
          dwellProgress: 0,
          dwellStartTime: 0,
          lastGazePoint: smoothedPoint
        };
      }

      // Accumulate dwell time
      const dwellTime = now - prevState.dwellStartTime;
      const progress = Math.min(dwellTime / dwellConfig.minDwellTime, 1.0);

      // Check if selection should trigger
      if (progress >= 1.0 && prevState.dwellProgress < 1.0) {
        lastSelectionTimeRef.current = now;
        onImageSelected(newTarget);
      }

      return {
        ...prevState,
        dwellProgress: progress,
        lastGazePoint: smoothedPoint
      };
    });

    animationFrameRef.current = requestAnimationFrame(trackGaze);
  }, [
    enabled,
    smoothGazePoint,
    findGazeTarget,
    dwellConfig,
    onImageSelected,
    isPointInImage
  ]);

  // Start/stop tracking based on enabled state
  useEffect(() => {
    if (enabled) {
      animationFrameRef.current = requestAnimationFrame(trackGaze);
    } else {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      setCurrentGazeTarget(null);
      setDwellState({
        targetId: null,
        dwellProgress: 0,
        dwellStartTime: 0,
        lastGazePoint: { x: 0, y: 0, confidence: 0, timestamp: 0 }
      });
    }

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [enabled, trackGaze]);

  // Initialize WebGazer when enabled (and stop when disabled)
  useEffect(() => {
    let cancelled = false;

    async function init() {
      if (!enabled || typeof window === 'undefined') return;

      try {
        // Dynamically import to avoid SSR/TS issues
        const mod: any = await import('webgazer');
        const wg: any = (window as any).webgazer || mod?.default || mod;
        if (!wg || cancelled) return;

        // Hide default overlays (best-effort; API varies by version)
        try { wg.showVideo(false); } catch {}
        try { wg.showGazeDot?.(false); } catch {}
        try { wg.showPredictionPoints?.(false); } catch {}

        // Begin camera and predictions
        await wg.begin();
        // Load any saved calibration (affine transform and/or center fallback)
        loadCalibrationFromStorage();
      } catch (e) {
        console.warn('[useGazeSelection] WebGazer initialization failed:', e);
      }
    }

    init();

    return () => {
      cancelled = true;
      // Stop camera when disabling to release device
      try {
        // Some versions expose .end(), others .pause()
        // @ts-ignore
        const wg: any = (window as any).webgazer;
        wg?.end?.();
      } catch {}
    };
  }, [enabled]);

  // Reset dwell state
  const resetDwell = useCallback(() => {
    setDwellState({
      targetId: null,
      dwellProgress: 0,
      dwellStartTime: 0,
      lastGazePoint: { x: 0, y: 0, confidence: 0, timestamp: 0 }
    });
    lastSelectionTimeRef.current = 0;
  }, []);

  return {
    currentGazeTarget,
    dwellState,
    resetDwell,
    imageBounds: imageBoundsRef.current
  };
}

// Helper function to get WebGazer data
function getWebGazerData(): { x: number; y: number; confidence: number } | null {
  // @ts-ignore - WebGazer types
  if (typeof window !== 'undefined' && window.webgazer) {
    // @ts-ignore
    const data = window.webgazer.getCurrentPrediction();
    if (data && data.x !== null && data.y !== null) {
      const { x: cx, y: cy } = applyCalibrationTransform(data.x, data.y);
      return {
        x: cx,
        y: cy,
        confidence: data.confidence || 0
      };
    }
  }
  return null;
}