import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { IntegrationSettings } from "../components/IntegrationSettings";

export default function SettingsPage() {
  const { user } = useAuth();
  const [secretKey, setSecretKey] = useState(localStorage.getItem("secret_key") || "sk_live_************************");

  const regenerate = () => {
    const newKey = `sk_live_${Math.random().toString(36).slice(2, 10)}****************`;
    setSecretKey(newKey);
    localStorage.setItem("secret_key", newKey);
    toast({ title: "Secret key regenerated" });
  };

  const copy = async () => {
    await navigator.clipboard.writeText(secretKey);
    toast({ title: "Copied to clipboard" });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Settings</h1>
        <p className="text-muted-foreground mt-1">Manage account and project configuration</p>
      </div>

      <Tabs defaultValue="profile" className="space-y-6">
        <TabsList>
          <TabsTrigger value="profile">User Profile</TabsTrigger>
          <TabsTrigger value="keys">Secret Key</TabsTrigger>
          <TabsTrigger value="project">Project Details</TabsTrigger>
          <TabsTrigger value="integration">Integration</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Profile</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input value={user?.email || ""} readOnly />
                </div>
                <div className="space-y-2">
                  <Label>Full Name</Label>
                  <Input placeholder="Enter name" />
                </div>
              </div>
              <Button className="bg-primary hover:bg-primary/90">Save Changes</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="keys" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Secret Key</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input value={secretKey} readOnly />
              <div className="flex gap-3">
                <Button variant="outline" onClick={copy}>Copy</Button>
                <Button onClick={regenerate} className="bg-primary hover:bg-primary/90">Regenerate</Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="project" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Project Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Project Name</Label>
                  <Input placeholder="Enter project name" />
                </div>
                <div className="space-y-2">
                  <Label>Environment</Label>
                  <Input placeholder="e.g., Production" />
                </div>
              </div>
              <Button className="bg-primary hover:bg-primary/90">Save Project</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="integration">
          <IntegrationSettings />
        </TabsContent>
      </Tabs>
    </div>
  );
}
