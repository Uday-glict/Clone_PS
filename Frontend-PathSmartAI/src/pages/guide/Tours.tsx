import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, Edit, Copy, Trash2, Eye, Search, Link as LinkIcon, BarChart3, CalendarDays, Download } from "lucide-react";
import { useNavigate } from "react-router-dom";
import TourDemo from "@/components/TourDemo";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getGuide, getToursByUser, getProductsByUser, deleteTour, getTourSteps } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { TourStepsPreviewModal } from "@/components/TourStepsPreviewModal";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DownloadGuideDialog } from "@/components/DownloadGuideDialog";
import { downloadGuide } from "@/lib/download-helper";
import { FullPageLoader } from "@/components/common/Loader";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const fallbackTours = [
  { id: "1", tour_name: "Onboarding Flow", status: "active", product_id: "prod_1" },
];

export default function Tours() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showTourDemo, setShowTourDemo] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "draft">("all");
  const [sort, setSort] = useState<"recent" | "name">("recent");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const [showIdFor, setShowIdFor] = useState<Record<string, boolean>>({});
  const [previewTourId, setPreviewTourId] = useState<string | null>(null);
  const [downloadDialogOpen, setDownloadDialogOpen] = useState(false);
  const [downloadTourId, setDownloadTourId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  useQuery({ queryKey: ["guide"], queryFn: async () => { try { const r = await getGuide(); return r.data; } catch { return null; } }});
  const { data } = useQuery({
    queryKey: ["tours","by-user"],
    queryFn: async () => {
      try {
        const userId = localStorage.getItem("auth_user_id") || "";
        if (!userId) return fallbackTours;
        const res = await getToursByUser(userId);
        const payload = res.data as any;
        if (Array.isArray(payload?.data)) return payload.data;
        if (Array.isArray(payload)) return payload;
        return fallbackTours;
      } catch {
        return fallbackTours;
      }
    }
  });
  const { data: products } = useQuery({
    queryKey: ["products","by-user","for-listing"],
    queryFn: async () => {
      const userId = localStorage.getItem("auth_user_id") || "";
      if (!userId) return [];
      const res = await getProductsByUser(userId);
      const payload = res.data as any;
      const list = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : [];
      return list;
    }
  });
  const productsIndex = (Array.isArray(products) ? products : []).reduce((acc: Record<string,{ name: string; url?: string }>, p: any) => {
    const id = p.id || p.product_id;
    const name = p.product_name || p.name || "";
    const url = p.target_url || p.targetUrl || "";
    if (id) acc[id] = { name, url };
    return acc;
  }, {});

  const handleDownloadClick = (e: React.MouseEvent, tourId: string) => {
    e.stopPropagation();
    setDownloadTourId(tourId);
    setDownloadDialogOpen(true);
  };

  const handleDownloadFormat = async (format: 'pdf' | 'docs365' | 'docs360' | 'html') => {
    if (!downloadTourId) return;
    
    const userId = localStorage.getItem("auth_user_id");
    if (!userId) {
        toast({ title: "Error", description: "User ID not found", variant: "destructive" });
        return;
    }

    setDownloadDialogOpen(false);

    await downloadGuide({
        guideId: downloadTourId,
        userId,
        type: 'MANUAL-GUIDE',
        format,
        filenamePrefix: "tour",
        toast,
        onStart: () => {
             setIsExporting(true);
        },
        onComplete: () => {
             setIsExporting(false);
             setDownloadTourId(null);
        },
        onSuccess: (url) => {
             setDownloadSuccessData({ url, format });
             setDownloadSuccessOpen(true);
        }
    });
  };

  return (
    <>
      {isExporting && (
        <FullPageLoader 
          text="Preparing Download" 
          subtext="Please wait while we generate your document..." 
        />
      )}
      {showTourDemo && <TourDemo />}
      <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Tours</h1>
          <p className="text-muted-foreground mt-1">
            Manage your product tours and onboarding flows
          </p>
        </div>
        <div className="flex gap-3">
          <Button 
            onClick={() => setShowTourDemo(true)} 
            variant="outline"
            className="border-accent text-accent hover:bg-accent/10"
          >
            <Eye className="mr-2 h-4 w-4" />
            Demo Tour
          </Button>
          <Button onClick={() => navigate("/guide/tours/new")} className="bg-primary hover:bg-primary/90">
            <Plus className="mr-2 h-4 w-4" />
            Create New Tour
          </Button>
        </div>
      </div>

      {/* Filters / Search */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tours"
            className="pl-9 rounded-full"
          />
        </div>
        <div className="flex items-center gap-2">
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as "all" | "active" | "draft")}>
            <SelectTrigger className="w-[130px] rounded-full">
              <SelectValue placeholder="All" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(v) => setSort(v as "recent" | "name")}>
            <SelectTrigger className="w-[140px] rounded-full">
              <SelectValue placeholder="Recent" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="recent">Recent</SelectItem>
              <SelectItem value="name">Name</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {(Array.isArray(data) ? data : fallbackTours)
          .filter((t: any) => {
            const q = search.trim().toLowerCase();
            const matchesSearch = !q || (t.tour_name || t.name || "").toLowerCase().includes(q) || (t.product_id || "").toLowerCase().includes(q);
            const matchesStatus = statusFilter === "all" || (t.status || "draft") === statusFilter;
            return matchesSearch && matchesStatus;
          })
          .sort((a: any, b: any) => {
            if (sort === "name") return (a.tour_name || a.name || "").localeCompare(b.tour_name || b.name || "");
            return 0;
          })
          .map((tour: any) => (
          <Card key={tour.id} className="hover:border-primary/50 transition-colors">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle
                  className="text-xl cursor-pointer hover:text-primary transition-colors"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowIdFor((prev) => ({ ...prev, [tour.id]: !prev[tour.id] }));
                  }}
                >
                  {tour.tour_name || tour.name}
                </CardTitle>
                <TooltipProvider>
                  {(tour.count_tour_steps ?? 0) > 0 && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-primary"
                          onClick={(e) => handleDownloadClick(e, tour.id)}
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Download your tour guide from here</p>
                      </TooltipContent>
                    </Tooltip>
                  )}
                </TooltipProvider>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 text-sm">
                <div className="grid grid-cols-[120px_1fr] gap-2 items-center">
                  <span className="text-muted-foreground">{showIdFor[tour.id] ? "Tour ID" : "Tour Name"}</span>
                  {showIdFor[tour.id] ? (
                    <span className="font-mono break-all leading-relaxed">{tour.id}</span>
                  ) : (
                    <span className="font-medium">{tour.tour_name || tour.name}</span>
                  )}
                </div>
                <div className="grid grid-cols-[120px_1fr] gap-2 items-center">
                  <span className="text-muted-foreground">Product ID</span>
                  <span className="font-mono break-all leading-relaxed">{tour.product?.product_id || tour.product_id || "-"}</span>
                </div>
                <div className="grid grid-cols-[120px_1fr] gap-2 items-center">
                  <span className="text-muted-foreground">Product Name</span>
                  <span className="font-medium">{productsIndex[tour.product?.product_id || tour.product_id]?.name || tour.product?.product_name || "-"}</span>
                </div>
                <div className="grid grid-cols-[120px_1fr] gap-2 items-center">
                  <span className="text-muted-foreground">Preview URL</span>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground truncate">
                    <LinkIcon className="h-4 w-4" />
                    {(productsIndex[tour.product?.product_id || tour.product_id]?.url || "").trim() || "-"}
                  </span>
                </div>
                <div className="grid grid-cols-[120px_1fr] gap-2 items-center">
                  <span className="text-muted-foreground">Steps</span>
                  <span className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-muted-foreground" />
                    {tour.count_tour_steps ?? 0}
                  </span>
                </div>
                {tour.created_date && (
                  <div className="grid grid-cols-[120px_1fr] gap-2 items-center">
                    <span className="text-muted-foreground">Created</span>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      <CalendarDays className="h-4 w-4" />
                      {new Date(tour.created_date).toLocaleString()}
                    </span>
                  </div>
                )}
                <div className="grid grid-cols-[1fr_auto] gap-2 items-center pt-2">
                  <div className="flex flex-wrap gap-2">
                    <Button 
                      variant="outline" 
                      className="rounded-full"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewTourId(tour.id);
                      }}
                    >
                      <Eye className="mr-2 h-4 w-4" />
                      Preview Steps
                    </Button>
                    <Button 
                      variant="outline" 
                      className="rounded-full"
                      onClick={(e) => {
                        e.stopPropagation();
                        const pid = tour.product?.product_id || tour.product_id;
                        const url = productsIndex[pid]?.url || "";
                        const userId = localStorage.getItem("auth_user_id") || "";
                        navigate(`/guide/tours/${tour.id}/edit`, { state: { productId: pid, userId, targetUrl: url } });
                      }}
                    >
                      <Edit className="mr-2 h-4 w-4" />
                      Edit Tour
                    </Button>
                    <Button 
                      variant="outline" 
                      className="rounded-full"
                      onClick={(e) => {
                        e.stopPropagation();
                        const pid = tour.product?.product_id || tour.product_id;
                        const url = productsIndex[pid]?.url || "";
                        const userId = localStorage.getItem("auth_user_id") || "";
                        navigate(`/guide/tours/${tour.id}/steps/new`, { state: { productId: pid, userId, targetUrl: url } });
                      }}
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Add Steps
                    </Button>
                    <Button 
                      variant="outline" 
                      className="rounded-full"
                      onClick={(e) => {
                        e.stopPropagation();
                        const pid = tour.product?.product_id || tour.product_id;
                        const url = productsIndex[pid]?.url || "";
                        const userId = localStorage.getItem("auth_user_id") || "";
                        navigate(`/guide/tours/${tour.id}/edit`, { state: { productId: pid, userId, targetUrl: url, openSteps: true } });
                      }}
                    >
                      <Edit className="mr-2 h-4 w-4" />
                      Manage Steps
                    </Button>
                  </div>
                  <div className="flex gap-2">
                    <Button 
                      variant="outline" 
                      size="icon" 
                      className="rounded-full"
                      onClick={(e) => { 
                        e.stopPropagation(); 
                        setCopyingId(tour.id);
                        const payload = { id: tour.id, tour_name: tour.tour_name || tour.name, product_id: tour.product_id };
                        navigator.clipboard.writeText(JSON.stringify(payload, null, 2)).then(() => {
                          toast({ title: "Copied tour info" });
                          setCopyingId(null);
                        }).catch(() => setCopyingId(null));
                      }}
                      aria-label="Copy"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button 
                      variant="outline" 
                      size="icon" 
                      className="rounded-full"
                      onClick={(e) => { e.stopPropagation(); setDeleteId(tour.id); }}
                      aria-label="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      </div>
      
      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete tour?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                try {
                  const userId = localStorage.getItem("auth_user_id") || "";
                  const id = deleteId as string;
                  await deleteTour(id, userId);
                  toast({ title: "Tour deleted" });
                  setDeleteId(null);
                  queryClient.invalidateQueries({ queryKey: ["tours","by-user"] });
                } catch (err) {
                  toast({ title: "Delete failed", variant: "destructive" });
                }
              }}
              className="bg-destructive hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <TourStepsPreviewModal 
        tourId={previewTourId} 
        onClose={() => setPreviewTourId(null)} 
      />

      <DownloadGuideDialog 
        open={downloadDialogOpen} 
        onOpenChange={setDownloadDialogOpen} 
        onDownload={handleDownloadFormat}
        isDownloading={isExporting}
      />
    </>
  );
}

