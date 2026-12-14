import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ArrowRight, ArrowLeft } from "lucide-react";

interface PreferencesStepProps {
  data: any;
  onNext: (data: any) => void;
  onBack: () => void;
  loading: boolean;
}

export function PreferencesStep({ data, onNext, onBack, loading }: PreferencesStepProps) {
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [weeklyReports, setWeeklyReports] = useState(true);
  const [productUpdates, setProductUpdates] = useState(true);
  const [tourNotifications, setTourNotifications] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNext({});
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground mb-2">Customize Your Experience</h2>
        <p className="text-muted-foreground">
          Set your preferences for notifications and updates
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50">
            <div className="space-y-0.5">
              <Label htmlFor="emailNotifications" className="cursor-pointer">
                Email Notifications
              </Label>
              <p className="text-sm text-muted-foreground">
                Receive important updates via email
              </p>
            </div>
            <Switch
              id="emailNotifications"
              checked={emailNotifications}
              onCheckedChange={setEmailNotifications}
            />
          </div>

          <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50">
            <div className="space-y-0.5">
              <Label htmlFor="weeklyReports" className="cursor-pointer">
                Weekly Reports
              </Label>
              <p className="text-sm text-muted-foreground">
                Get weekly analytics and insights
              </p>
            </div>
            <Switch
              id="weeklyReports"
              checked={weeklyReports}
              onCheckedChange={setWeeklyReports}
            />
          </div>

          <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50">
            <div className="space-y-0.5">
              <Label htmlFor="productUpdates" className="cursor-pointer">
                Product Updates
              </Label>
              <p className="text-sm text-muted-foreground">
                Stay informed about new features
              </p>
            </div>
            <Switch
              id="productUpdates"
              checked={productUpdates}
              onCheckedChange={setProductUpdates}
            />
          </div>

          <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50">
            <div className="space-y-0.5">
              <Label htmlFor="tourNotifications" className="cursor-pointer">
                Tour Notifications
              </Label>
              <p className="text-sm text-muted-foreground">
                Get notified about tour completions
              </p>
            </div>
            <Switch
              id="tourNotifications"
              checked={tourNotifications}
              onCheckedChange={setTourNotifications}
            />
          </div>
        </div>

        <div className="flex gap-3 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onBack}
            className="flex-1"
            disabled={loading}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
          <Button
            type="submit"
            className="flex-1 bg-primary hover:bg-primary/90"
            disabled={loading}
          >
            {loading ? (
              <>
                <Spinner size="sm" className="mr-2" />
                Saving...
              </>
            ) : (
              <>
                Continue
                <ArrowRight className="ml-2 h-4 w-4" />
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
