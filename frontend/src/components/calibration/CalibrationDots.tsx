import { useState, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface CalibrationStep {
  id: number;
  name: string;
  position: { x: number; y: number }; // percentage of container/screen
}

interface CalibrationDotsProps {
  currentStep: number;
  calibrationSteps: CalibrationStep[];
  onCalibrationPoint: (pointData: any) => void;
  isCalibrating: boolean;
}

type SamplePoint = { x: number; y: number; confidence: number; timestamp: number };

export const CalibrationDots = ({
  currentStep,
  calibrationSteps,
  onCalibrationPoint,
  isCalibrating
}: CalibrationDotsProps) => {
  const [countdown, setCountdown] = useState(3);
  const [isActive, setIsActive] = useState(false);

  // Sampling state
  const samplesRef = useRef<SamplePoint[]>([]);
  const rafRef = useRef<number | null>(null);
  const stepRef = useRef<number>(currentStep);

  // Start/stop a rAF loop that samples WebGazer predictions while the current step is active
  useEffect(() => {
    stepRef.current = currentStep;

    if (currentStep >= 0 && currentStep < calibrationSteps.length) {
      setIsActive(true);
      setCountdown(3);
      samplesRef.current = [];

      // Sampling loop
      const sampleLoop = () => {
        // @ts-ignore
        const wg: any = typeof window !== "undefined" ? (window as any).webgazer : null;
        if (wg) {
          try {
            const data = wg.getCurrentPrediction?.();
            if (data && data.x != null && data.y != null) {
              const conf = typeof data.confidence === "number" ? data.confidence : 0;
              // Gate by a small confidence threshold to avoid noise
              if (conf >= 0.15) {
                samplesRef.current.push({
                  x: data.x,
                  y: data.y,
                  confidence: conf,
                  timestamp: performance.now(),
                });
                // Keep last N to bound memory
                if (samplesRef.current.length > 240) {
                  samplesRef.current = samplesRef.current.slice(-160);
                }
              }
            }
          } catch {}
        }
        if (isActive && stepRef.current === currentStep) {
          rafRef.current = requestAnimationFrame(sampleLoop);
        }
      };

      rafRef.current = requestAnimationFrame(sampleLoop);

      // Countdown timer
      const interval = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            // Give a tiny delay to ensure last samples are included
            setTimeout(() => {
              // Compute averaged sample for this step
              const samples = samplesRef.current;
              let avgX = 0, avgY = 0, avgConf = 0;
              const n = samples.length;
              if (n > 0) {
                for (const s of samples) {
                  avgX += s.x;
                  avgY += s.y;
                  avgConf += s.confidence;
                }
                avgX /= n;
                avgY /= n;
                avgConf /= n;
              } else {
                // No samples; pass null measured so caller can decide how to handle
                avgX = NaN; avgY = NaN; avgConf = 0;
              }

              onCalibrationPoint({
                step: currentStep,
                name: calibrationSteps[currentStep].name,
                // percentage target (container/screen-relative)
                positionPercent: calibrationSteps[currentStep].position,
                measured: Number.isFinite(avgX) && Number.isFinite(avgY)
                  ? { x: avgX, y: avgY, confidenceAvg: avgConf, count: n, timestamp: Date.now() }
                  : null,
              });

              setIsActive(false);
              // Stop sampling rAF for this step
              if (rafRef.current != null) {
                cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
              }
            }, 100);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      return () => {
        clearInterval(interval);
        if (rafRef.current != null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      };
    }
  // We intentionally omit onCalibrationPoint from deps to avoid restarting sampling mid-step
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep, calibrationSteps]);

  return (
    <div className="relative w-full h-full">
      {calibrationSteps.map((step, index) => {
        const isCurrentStep = index === currentStep;
        const isCompleted = index < currentStep;

        return (
          <div
            key={step.id}
            className={cn(
              "absolute w-8 h-8 rounded-full border-4 transition-all duration-500 transform -translate-x-1/2 -translate-y-1/2",
              {
                "bg-primary border-primary-glow shadow-warm animate-gentle-pulse": isCurrentStep && isActive,
                "bg-green-500 border-green-400 shadow-soft": isCompleted,
                "bg-muted border-muted-foreground/50": !isCurrentStep && !isCompleted,
                "scale-150": isCurrentStep,
                "scale-100": !isCurrentStep
              }
            )}
            style={{
              left: `${step.position.x}%`,
              top: `${step.position.y}%`
            }}
          >
            {isCurrentStep && isActive && countdown > 0 && (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-white font-bold text-sm">
                  {countdown}
                </span>
              </div>
            )}

            {isCompleted && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-3 h-3 bg-white rounded-full" />
              </div>
            )}
          </div>
        );
      })}

      {/* Instruction overlay */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="text-center space-y-2">
          <div className="text-lg font-medium text-foreground/80">
            {isActive ? `Look at the ${calibrationSteps[currentStep]?.name} dot` : "Get ready..."}
          </div>
          {isActive && countdown > 0 && (
            <div className="text-sm text-muted-foreground">
              Hold your gaze for {countdown} seconds
            </div>
          )}
        </div>
      </div>
    </div>
  );
};