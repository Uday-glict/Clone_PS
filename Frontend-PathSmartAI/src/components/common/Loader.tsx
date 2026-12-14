import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type SpinnerProps = React.ComponentPropsWithoutRef<typeof Loader2> & {
  size?: "sm" | "md" | "lg" | "xl";
  variant?: "default" | "primary" | "secondary" | "white" | "muted";
};

export const Spinner = ({ className, size = "md", variant = "default", ...props }: SpinnerProps) => {
  const sizeClasses = {
    sm: "h-4 w-4",
    md: "h-6 w-6",
    lg: "h-8 w-8",
    xl: "h-12 w-12",
  };

  const variantClasses = {
    default: "text-foreground",
    primary: "text-primary",
    secondary: "text-secondary",
    white: "text-white",
    muted: "text-muted-foreground",
  };

  return (
    <Loader2 
      className={cn("animate-spin", sizeClasses[size], variantClasses[variant], className)} 
      {...props} 
    />
  );
};

interface FullPageLoaderProps {
  text?: string;
  subtext?: string;
  className?: string;
}

export const FullPageLoader = ({ text = "Loading...", subtext, className }: FullPageLoaderProps) => {
  return (
    <div className={cn("fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm", className)}>
      <div className="bg-background border border-border rounded-lg p-6 shadow-xl flex flex-col items-center gap-4 animate-in fade-in zoom-in-95 duration-200 min-w-[200px] max-w-sm mx-4">
        <Spinner size="lg" variant="primary" />
        <div className="text-center space-y-1 w-full">
          <h3 className="font-semibold text-lg text-foreground">{text}</h3>
          {subtext && <p className="text-muted-foreground text-sm break-words">{subtext}</p>}
        </div>
      </div>
    </div>
  );
};

interface SectionLoaderProps {
  text?: string;
  className?: string;
  minHeight?: string | number;
  size?: "sm" | "md" | "lg" | "xl";
}

export const SectionLoader = ({ text, className, minHeight = 200, size = "md" }: SectionLoaderProps) => {
  return (
    <div 
      className={cn("flex flex-col items-center justify-center gap-3 w-full p-4", className)}
      style={{ minHeight }}
    >
      <Spinner size={size} variant="primary" />
      {text && <p className="text-muted-foreground text-sm font-medium animate-pulse">{text}</p>}
    </div>
  );
};

export default { Spinner, FullPageLoader, SectionLoader };
