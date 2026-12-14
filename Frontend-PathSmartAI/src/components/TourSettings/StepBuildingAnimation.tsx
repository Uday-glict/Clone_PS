import { useEffect, useState } from "react";
import { Zap, CheckCircle2 } from "lucide-react";
import { Progress } from "@/components/ui/progress";

interface StepBuildingAnimationProps {
  onComplete: () => void;
}

export const StepBuildingAnimation = ({ onComplete }: StepBuildingAnimationProps) => {
  const [progress, setProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState(0);

  const steps = [
    "Analyzing configured anchor method...",
    "Identifying page elements...",
    "Generating tour steps...",
    "Optimizing tour flow...",
    "Finalizing tour structure..."
  ];

  useEffect(() => {
    const progressInterval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          clearInterval(progressInterval);
          setTimeout(() => onComplete(), 300);
          return 100;
        }
        return prev + 2;
      });
    }, 50);

    return () => clearInterval(progressInterval);
  }, [onComplete]);

  useEffect(() => {
    const stepIndex = Math.floor((progress / 100) * steps.length);
    setCurrentStep(Math.min(stepIndex, steps.length - 1));
  }, [progress, steps.length]);

  return (
    <div className="fixed inset-0 bg-background/95 backdrop-blur-sm z-50 flex items-center justify-center animate-fade-in">
      <div className="max-w-md w-full p-8 space-y-6">
        <div className="flex items-center justify-center">
          <div className="relative">
            <Zap className="h-16 w-16 text-primary animate-pulse" />
            <div className="absolute inset-0 animate-ping">
              <Zap className="h-16 w-16 text-primary opacity-20" />
            </div>
          </div>
        </div>

        <div className="text-center space-y-2">
          <h3 className="text-2xl font-bold text-foreground">Building Your Tour</h3>
          <p className="text-muted-foreground">
            Creating intelligent tour steps from your configuration
          </p>
        </div>

        <div className="space-y-4">
          <Progress value={progress} className="h-2" />
          
          <div className="space-y-2">
            {steps.map((step, index) => (
              <div
                key={index}
                className={`flex items-center gap-3 p-3 rounded-lg transition-all duration-300 ${
                  index === currentStep
                    ? "bg-primary/10 border border-primary/20"
                    : index < currentStep
                    ? "bg-muted/50"
                    : "opacity-40"
                }`}
              >
                {index < currentStep ? (
                  <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                ) : index === currentStep ? (
                  <Spinner size="sm" variant="primary" />
                ) : (
                  <div className="h-4 w-4 rounded-full border-2 border-muted shrink-0" />
                )}
                <span className="text-sm text-foreground">{step}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground">
          {Math.round(progress)}% complete
        </p>
      </div>
    </div>
  );
};
