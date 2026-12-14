import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { toast } from "@/hooks/use-toast";
import { CheckCircle2 } from "lucide-react";
import { PersonalInfoStep } from "@/components/onboarding/PersonalInfoStep";
import { CompanyInfoStep } from "@/components/onboarding/CompanyInfoStep";
import { RoleSelectionStep } from "@/components/onboarding/RoleSelectionStep";
import { PreferencesStep } from "@/components/onboarding/PreferencesStep";
import { CompletionStep } from "@/components/onboarding/CompletionStep";
import Logo from "@/assets/Logo_Horizontal.svg";

const steps = [
  { number: 1, name: "Personal Info", description: "Tell us about yourself" },
  { number: 2, name: "Company Details", description: "Your organization information" },
  { number: 3, name: "Role Selection", description: "Choose your role and permissions" },
  { number: 4, name: "Preferences", description: "Customize your experience" },
  { number: 5, name: "Complete", description: "You're all set!" },
];

export default function CustomerOnboarding() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [customerData, setCustomerData] = useState<any>({});

  useEffect(() => {
    if (user) {
      loadCustomerData();
    }
  }, [user]);

  const loadCustomerData = async () => {
    const { data, error } = await supabase
      .from("customers")
      .select("*")
      .eq("id", user?.id)
      .maybeSingle();

    if (data) {
      setCustomerData(data);
      setCurrentStep(data.onboarding_step || 1);
    }
  };

  const updateOnboardingStep = async (step: number, data: any) => {
    setLoading(true);

    const { error: customerError } = await supabase
      .from("customers")
      .update({
        ...data,
        onboarding_step: step,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user?.id);

    if (customerError) {
      toast({
        title: "Error",
        description: "Failed to save progress. Please try again.",
        variant: "destructive",
      });
      setLoading(false);
      return;
    }

    const { error: progressError } = await supabase
      .from("onboarding_progress")
      .insert({
        customer_id: user?.id,
        step_number: currentStep,
        step_name: steps[currentStep - 1].name,
        completed: true,
        data: data,
        completed_at: new Date().toISOString(),
      });

    setLoading(false);
    setCustomerData({ ...customerData, ...data });
    setCurrentStep(step);
  };

  const handleComplete = async () => {
    setLoading(true);

    const { error } = await supabase
      .from("customers")
      .update({
        onboarding_completed: true,
        onboarding_step: 5,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user?.id);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to complete onboarding. Please try again.",
        variant: "destructive",
      });
      setLoading(false);
      return;
    }

    toast({
      title: "Onboarding Complete!",
      description: "Welcome to Pathwise AI. Let's get started!",
      variant: "success" as any,
    });

    setLoading(false);
    navigate("/");
  };

  const progress = (currentStep / steps.length) * 100;

  return (
    <div className="min-h-screen bg-background dark flex flex-col">
      <div className="border-b border-border bg-card">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <img src={Logo} alt="Pathwise" className="h-8" />
          <div className="text-sm text-muted-foreground">
            Step {currentStep} of {steps.length}
          </div>
        </div>
      </div>

      <div className="flex-1 container mx-auto px-6 py-12 max-w-4xl">
        <div className="mb-8">
          <Progress value={progress} className="h-2" />
          <div className="flex justify-between mt-4">
            {steps.map((step) => (
              <div
                key={step.number}
                className={`flex flex-col items-center ${
                  step.number <= currentStep ? "opacity-100" : "opacity-40"
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center mb-2 ${
                    step.number < currentStep
                      ? "bg-primary text-primary-foreground"
                      : step.number === currentStep
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {step.number < currentStep ? (
                    <CheckCircle2 className="h-5 w-5" />
                  ) : (
                    step.number
                  )}
                </div>
                <div className="text-xs font-medium text-center hidden sm:block">
                  {step.name}
                </div>
              </div>
            ))}
          </div>
        </div>

        <Card>
          <CardContent className="p-8">
            {currentStep === 1 && (
              <PersonalInfoStep
                data={customerData}
                onNext={(data) => updateOnboardingStep(2, data)}
                loading={loading}
              />
            )}
            {currentStep === 2 && (
              <CompanyInfoStep
                data={customerData}
                onNext={(data) => updateOnboardingStep(3, data)}
                onBack={() => setCurrentStep(1)}
                loading={loading}
              />
            )}
            {currentStep === 3 && (
              <RoleSelectionStep
                data={customerData}
                onNext={(data) => updateOnboardingStep(4, data)}
                onBack={() => setCurrentStep(2)}
                loading={loading}
              />
            )}
            {currentStep === 4 && (
              <PreferencesStep
                data={customerData}
                onNext={(data) => updateOnboardingStep(5, data)}
                onBack={() => setCurrentStep(3)}
                loading={loading}
              />
            )}
            {currentStep === 5 && (
              <CompletionStep
                data={customerData}
                onComplete={handleComplete}
                loading={loading}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
