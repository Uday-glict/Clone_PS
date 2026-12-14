import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { getProductById, updateProduct, deleteProduct } from "@/lib/api";
import { useState } from "react";

export default function ProductDetail() {
  const { productId } = useParams();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("draft");
  const [environment, setEnvironment] = useState("development");
  const [targetUrl, setTargetUrl] = useState("");
  const [reason, setReason] = useState("");
  const { data, isLoading } = useQuery({ queryKey: ["product", productId], queryFn: async () => {
    try {
      const res = await getProductById(productId!);
      const arr = Array.isArray(res.data?.data) ? res.data.data : [];
      const p = arr[0];
      if (p) {
        setName(p.product_name || "");
        setDescription(p.product_description || "");
        setStatus(p.status || "draft");
        setEnvironment(p.environment || "development");
        setTargetUrl(p.target_url || "");
      }
      return p as any;
    } catch (err: any) {
      toast({ title: "Failed to load", description: err?.response?.data?.message || err?.message || "Error", variant: "destructive" });
      return null as any;
    }
  }});

  if (isLoading) {
    return (
      <div className="grid grid-cols-[300px_1fr] gap-6">
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-40" />
          </CardHeader>
          <CardContent className="space-y-3">
            {[...Array(3)].map((_, i) => (<Skeleton key={i} className="h-8 w-full" />))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-60" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-40 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-bold text-foreground">{name}</h1>
          <Badge variant={status === "active" ? "default" : "secondary"}>{status}</Badge>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => navigate(`/product/${productId}/knowledge-hub`)}
          >
            Knowledge Hub
          </Button>
          <Button
            variant="default"
            onClick={async () => {
              const userId = localStorage.getItem("auth_user_id") || "";
              if (!userId) {
                toast({ title: "Missing user", description: "Login first", variant: "destructive" });
                return;
              }
              try {
                await updateProduct(productId!, {
                  modified_by: userId,
                  product_name: name,
                  product_description: description,
                  status,
                  environment,
                  target_url: targetUrl,
                  reason,
                });
                toast({ title: "Product updated" });
              } catch (err: any) {
                toast({ title: "Update failed", description: err?.response?.data?.message || err?.message || "Error", variant: "destructive" });
              }
            }}
          >
            Save
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              const userId = localStorage.getItem("auth_user_id") || "";
              if (!userId) {
                toast({ title: "Missing user", description: "Login first", variant: "destructive" });
                return;
              }
              try {
                await deleteProduct(productId!, { user_id: userId, reason: reason || "update" });
                toast({ title: "Product deleted" });
                navigate("/guide/products");
              } catch (err: any) {
                toast({ title: "Delete failed", description: err?.response?.data?.message || err?.message || "Error", variant: "destructive" });
              }
            }}
          >
            Delete
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Product Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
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
                <Label>Target URL</Label>
                <Input value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Reason</Label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Update reason" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Preview</CardTitle>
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
