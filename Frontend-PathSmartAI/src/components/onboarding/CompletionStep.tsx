import { Button } from "@/components/ui/button";
import { CheckCircle2, Sparkles } from "lucide-react";

interface CompletionStepProps {
  data: any;
  onComplete: () => void;
  loading: boolean;
}

export function CompletionStep({ data, onComplete, loading }: CompletionStepProps) {
  return (
    <div className="space-y-6 text-center py-8">
      <div className="flex justify-center">
        <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center">
          <CheckCircle2 className="h-10 w-10 text-primary" />
        </div>
      </div>

      <div>
        <h2 className="text-2xl font-bold text-foreground mb-2">You're All Set!</h2>
        <p className="text-muted-foreground max-w-md mx-auto">
          Your account has been configured successfully. You're ready to start using Pathwise AI.
        </p>
      </div>

      <div className="space-y-3 max-w-md mx-auto">
        <div className="p-4 rounded-lg bg-muted/50 text-left">
          <div className="flex items-center gap-3 mb-2">
            <CheckCircle2 className="h-5 w-5 text-primary" />
            <span className="font-medium">Profile Setup Complete</span>
          </div>
          <p className="text-sm text-muted-foreground ml-8">
            Your personal and company information has been saved
          </p>
        </div>

        <div className="p-4 rounded-lg bg-muted/50 text-left">
          <div className="flex items-center gap-3 mb-2">
            <CheckCircle2 className="h-5 w-5 text-primary" />
            <span className="font-medium">Role Assigned</span>
          </div>
          <p className="text-sm text-muted-foreground ml-8">
            Your permissions have been configured
          </p>
        </div>

        <div className="p-4 rounded-lg bg-muted/50 text-left">
          <div className="flex items-center gap-3 mb-2">
            <CheckCircle2 className="h-5 w-5 text-primary" />
            <span className="font-medium">Preferences Saved</span>
          </div>
          <p className="text-sm text-muted-foreground ml-8">
            Your notification settings are ready
          </p>
        </div>
      </div>

      <div className="pt-6">
        <Button
          onClick={onComplete}
          className="bg-primary hover:bg-primary/90 px-8"
          disabled={loading}
          size="lg"
        >
          {loading ? (
            <>
              <Spinner size="sm" className="mr-2" />
              Completing...
            </>
          ) : (
            <>
              <Sparkles className="mr-2 h-5 w-5" />
              Get Started
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
