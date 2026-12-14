import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowRight, ArrowLeft, Shield, Users, Eye, Crown } from "lucide-react";
import { Spinner } from "@/components/common/Loader";

interface Role {
  id: string;
  name: string;
  description: string;
}

interface RoleSelectionStepProps {
  data: any;
  onNext: (data: any) => void;
  onBack: () => void;
  loading: boolean;
}

const roleIcons: Record<string, any> = {
  Admin: Crown,
  Manager: Shield,
  User: Users,
  Viewer: Eye,
};

export function RoleSelectionStep({ data, onNext, onBack, loading }: RoleSelectionStepProps) {
  const { user } = useAuth();
  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedRole, setSelectedRole] = useState<string>("");
  const [loadingRoles, setLoadingRoles] = useState(true);

  useEffect(() => {
    loadRoles();
  }, []);

  const loadRoles = async () => {
    const { data: rolesData, error } = await supabase
      .from("roles")
      .select("*")
      .order("name");

    if (!error && rolesData) {
      setRoles(rolesData);
    }
    setLoadingRoles(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (selectedRole) {
      await supabase
        .from("customer_roles")
        .insert({
          customer_id: user?.id,
          role_id: selectedRole,
        });
    }

    onNext({});
  };

  if (loadingRoles) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner size="lg" variant="primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground mb-2">Choose Your Role</h2>
        <p className="text-muted-foreground">
          Select the role that best describes your responsibilities
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {roles.map((role) => {
            const Icon = roleIcons[role.name] || Users;
            const isSelected = selectedRole === role.id;

            return (
              <Card
                key={role.id}
                className={`p-6 cursor-pointer transition-all ${
                  isSelected
                    ? "border-primary bg-primary/5"
                    : "hover:border-primary/50"
                }`}
                onClick={() => setSelectedRole(role.id)}
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`h-12 w-12 rounded-lg flex items-center justify-center ${
                      isSelected ? "bg-primary text-primary-foreground" : "bg-muted"
                    }`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-foreground mb-1">{role.name}</h3>
                    <p className="text-sm text-muted-foreground">{role.description}</p>
                    {isSelected && (
                      <Badge className="mt-2 bg-primary text-primary-foreground">
                        Selected
                      </Badge>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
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
            disabled={loading || !selectedRole}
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
