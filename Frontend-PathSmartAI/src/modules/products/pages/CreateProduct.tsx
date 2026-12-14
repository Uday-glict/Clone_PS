import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { createProduct } from "@/lib/api";
import { toast } from "@/hooks/use-toast";

export default function CreateProduct() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [targetUrl, setTargetUrl] = useState("https://example.com");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("draft");
  const [environment, setEnvironment] = useState("production");
  const [category, setCategory] = useState("web");
  const [trackingEnabled, setTrackingEnabled] = useState(true);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-foreground">Create Product</h1>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[45%_55%] gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Product Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" placeholder="Enter product name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" placeholder="Brief overview" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Environment</Label>
                <Select value={environment} onValueChange={setEnvironment}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="production">Production</SelectItem>
                    <SelectItem value="staging">Staging</SelectItem>
                    <SelectItem value="development">Development</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="web">Web App</SelectItem>
                    <SelectItem value="mobile">Mobile App</SelectItem>
                    <SelectItem value="service">Service</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="target">Target URL</Label>
              <Input id="target" placeholder="https://yourapp.com" value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} />
              <p className="text-xs text-muted-foreground">Used for tour preview and step anchoring.</p>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
              <div>
                <Label>Enable basic tracking</Label>
                <p className="text-xs text-muted-foreground">Collect minimal usage metrics for guides.</p>
              </div>
              <Switch checked={trackingEnabled} onCheckedChange={setTrackingEnabled} />
            </div>
            <div className="flex gap-3">
              <Button
                className="bg-primary hover:bg-primary/90"
                onClick={async () => {
                  const userId = localStorage.getItem("auth_user_id") || "";
                  if (!userId) {
                    toast({ title: "Missing user", description: "Login first to get user id", variant: "destructive" });
                    return;
                  }
                  try {
                    const res = await createProduct({
                      user_id: userId,
                      product_name: name,
                      product_description: description,
                      environment,
                      target_url: targetUrl,
                    });
                    toast({ title: "Product created", description: res.data?.message || "Success" });
                    navigate(`/guide/products`);
                  } catch (err: any) {
                    toast({ title: "Create failed", description: err?.response?.data?.message || err?.message || "Error", variant: "destructive" });
                  }
                }}
              >
                Save
              </Button>
              <Button variant="outline" onClick={() => navigate(-1)}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Live Preview</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg overflow-hidden border border-border">
              <iframe title="Product Preview" src={targetUrl} className="w-full h-[560px] bg-background" />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
