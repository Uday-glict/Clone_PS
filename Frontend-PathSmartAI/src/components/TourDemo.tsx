import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { X, ArrowRight, ArrowLeft } from "lucide-react";

const tourSteps = [
  {
    title: "Welcome to Your Dashboard",
    description: "Let's take a quick tour to help you get started with Pathwise. We'll show you the key features in just 2 minutes.",
    target: ".stat-card:first-child",
    placement: "bottom"
  },
  {
    title: "Track Your Active Users",
    description: "Monitor your daily active users in real-time. Click on any stat card to dive deeper into the metrics.",
    target: ".stat-card:first-child",
    placement: "right"
  },
  {
    title: "View Session Analytics",
    description: "See total sessions and understand how users are interacting with your product. Track trends over time.",
    target: ".stat-card:nth-child(2)",
    placement: "right"
  },
  {
    title: "Monitor Errors",
    description: "Keep an eye on error events to maintain a smooth user experience. Click here to investigate specific issues.",
    target: ".stat-card:nth-child(3)",
    placement: "left"
  },
  {
    title: "Tour Performance",
    description: "Track how your product tours are performing. High completion rates mean users find your guidance valuable.",
    target: ".stat-card:nth-child(4)",
    placement: "left"
  },
  {
    title: "Manage Your Tours",
    description: "Access all your product tours here. You can view active tours, edit drafts, or create new ones.",
    target: ".recent-tours-card",
    placement: "top"
  },
  {
    title: "Create New Tours",
    description: "Ready to guide your users? Click here to create a new product tour using our AI-powered builder.",
    target: ".create-tour-btn",
    placement: "bottom"
  }
];

export default function TourDemo() {
  const [currentStep, setCurrentStep] = useState(0);
  const [isActive, setIsActive] = useState(true);

  if (!isActive) return null;

  const step = tourSteps[currentStep];
  const progress = ((currentStep + 1) / tourSteps.length) * 100;

  return (
    <>
      <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 pointer-events-none" />
      
      <Card className="fixed z-50 max-w-md p-6 space-y-4 animate-fade-in shadow-2xl border-primary/20"
        style={{
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)"
        }}
      >
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <div className="text-xs text-muted-foreground">
              Step {currentStep + 1} of {tourSteps.length}
            </div>
            <h3 className="text-xl font-bold text-foreground">{step.title}</h3>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsActive(false)}
            className="h-8 w-8"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="h-1 bg-muted rounded-full overflow-hidden">
          <div 
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        <p className="text-muted-foreground">{step.description}</p>

        <div className="flex items-center justify-between pt-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCurrentStep(Math.max(0, currentStep - 1))}
            disabled={currentStep === 0}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>

          {currentStep < tourSteps.length - 1 ? (
            <Button
              size="sm"
              onClick={() => setCurrentStep(currentStep + 1)}
              className="bg-primary hover:bg-primary/90"
            >
              Next
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={() => setIsActive(false)}
              className="bg-primary hover:bg-primary/90"
            >
              Finish Tour
            </Button>
          )}
        </div>
      </Card>
    </>
  );
}
