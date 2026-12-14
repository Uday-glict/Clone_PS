import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { getProductsByUser, deleteProduct } from "@/lib/api";
import { toast } from "@/hooks/use-toast";
import { Boxes, Globe, Link as LinkIcon, CheckCircle2, Clock, Pencil, Trash2, BarChart3, BookOpen } from "lucide-react";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";

export default function ProductsList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  type ProductAPI = {
    id: string;
    product_unique_id: string;
    product_name: string;
    product_description: string;
    status: string;
    environment: string;
    target_url: string;
    is_active: boolean;
    created_date: string;
    tour_count: string;
  };
  type ProductListItem = {
    id: string;
    name: string;
    status: string;
    environment: string;
    targetUrl: string;
    isActive: boolean;
    createdDate: string;
    toursCount: number;
  };
  const { data, isLoading } = useQuery<ProductListItem[]>({ queryKey: ["products"], queryFn: async () => {
    const userId = localStorage.getItem("auth_user_id") || "";
    if (!userId) {
      toast({ title: "Missing user", description: "Login first to load products", variant: "destructive" });
      return [];
    }
    try {
      const res = await getProductsByUser(userId);
      const payload = (res.data?.data ?? []) as ProductAPI[];
      return Array.isArray(payload)
        ? payload.map((p) => ({
            id: p.id,
            name: p.product_name,
            status: p.status,
            environment: p.environment,
            targetUrl: p.target_url,
            isActive: p.is_active,
            createdDate: p.created_date,
            toursCount: Number(p.tour_count) || 0,
          }))
        : [];
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      const msg = apiMsg || (err instanceof Error ? err.message : "Error");
      toast({ title: "Failed to load", description: msg, variant: "destructive" });
      return [];
    }
  }});
  const handleDelete = async (id: string) => {
    const userId = localStorage.getItem("auth_user_id") || "";
    if (!userId) {
      toast({ title: "Missing user", description: "Login first", variant: "destructive" });
      return;
    }
    try {
      await deleteProduct(id, { user_id: userId, reason: "update" });
      toast({ title: "Product deleted" });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      const msg = apiMsg || (err instanceof Error ? err.message : "Error");
      toast({ title: "Delete failed", description: msg, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Products</h1>
          <p className="text-muted-foreground mt-1">Manage products and their tours</p>
        </div>
        <Button onClick={() => navigate("/guide/products/new")} className="bg-primary hover:bg-primary/90">Create Product</Button>
      </div>

      <div className="flex gap-3">
        <Input placeholder="Search products" className="max-w-sm" />
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[...Array(4)].map((_, i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-6 w-40" />
              </CardHeader>
              <CardContent className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-32" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {(Array.isArray(data) ? data : []).map((p) => (
            <Card
              key={p.id}
              className="hover:border-primary/50 transition-colors cursor-pointer"
              onClick={() => navigate(`/guide/products/${p.id}`)}
            >
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center">
                      <Boxes className="h-5 w-5 text-primary" />
                    </div>
                    <CardTitle className="text-lg font-semibold tracking-wide">{p.name}</CardTitle>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={p.status === "active" ? "default" : "secondary"} className="gap-1">
                      {p.status === "active" ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                      {p.status}
                    </Badge>
                    <Badge variant="outline" className="hidden md:inline gap-1">
                      <Globe className="h-3.5 w-3.5" />
                      {p.environment}
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <BarChart3 className="h-4 w-4" />
                      <span className="font-medium">{p.toursCount}</span>
                      <span>tours</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <LinkIcon className="h-4 w-4" />
                      <span className="truncate max-w-[420px]">{p.targetUrl}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/product/${p.id}/knowledge-hub`);
                      }}
                    >
                      <BookOpen className="h-3.5 w-3.5 mr-1" />
                      Knowledge Hub
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/guide/products/${p.id}`);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5 mr-1" />
                      Edit
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-1" />
                          Delete
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete product?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This will permanently remove the product. You can’t undo this action.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDelete(p.id)}
                          >
                            Confirm Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
