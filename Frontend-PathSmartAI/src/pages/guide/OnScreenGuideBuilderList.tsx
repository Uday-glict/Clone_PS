import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Eye, Edit, Trash2, Monitor, Search, Sparkles, FileText, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner, FullPageLoader } from "@/components/common/Loader";
import { DownloadSuccessDialog } from "@/components/DownloadSuccessDialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getOnScreenGuidesByUser, deleteOnScreenGuide, getOnScreenSession } from "@/lib/api";
import { toast } from "@/hooks/use-toast";
import { DownloadGuideDialog } from "@/components/DownloadGuideDialog";
import { downloadGuide } from "@/lib/download-helper";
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
import { OnScreenGuidePreviewModal } from "@/onscreenguide/components/OnScreenGuidePreviewModal";

export const OnScreenGuideBuilderList = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [downloadDialogOpen, setDownloadDialogOpen] = useState(false);
  const [downloadGuideId, setDownloadGuideId] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [downloadSuccessOpen, setDownloadSuccessOpen] = useState(false);
  const [downloadSuccessData, setDownloadSuccessData] = useState<{ url: string; format: string }>({ url: "", format: "" });

  const userId = localStorage.getItem("auth_user_id") || "";

  const { data: guides, isLoading } = useQuery({
    queryKey: ["onscreen-guides", userId],
    queryFn: async () => {
      if (!userId) return [];
      const res = await getOnScreenGuidesByUser(userId);
      // API returns { success: true, data: [...] }
      return res.data.data || [];
    },
    enabled: !!userId,
  });

  const handleDownloadClick = (guideId: string) => {
    setDownloadGuideId(guideId);
    setDownloadDialogOpen(true);
  };

  const handleDownloadFormat = async (format: 'pdf' | 'docs365' | 'docs360' | 'html') => {
    if (!downloadGuideId) return;
    
    const userId = localStorage.getItem("auth_user_id");
    if (!userId) {
        toast({ title: "Error", description: "User ID not found", variant: "destructive" });
        return;
    }

    setDownloadDialogOpen(false);

    await downloadGuide({
        guideId: downloadGuideId,
        userId,
        type: 'ONSCREEN-GUIDE',
        format,
        filenamePrefix: "guide",
        toast,
        onStart: () => {
             setGeneratingId(downloadGuideId);
        },
        onComplete: () => {
             setGeneratingId(null);
        },
        onSuccess: (url) => {
             setDownloadSuccessData({ url, format });
             setDownloadSuccessOpen(true);
        }
    });
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteOnScreenGuide(deleteId);
      toast({ title: "Guide deleted successfully" });
      queryClient.invalidateQueries({ queryKey: ["onscreen-guides"] });
    } catch (error) {
      console.error(error);
      toast({ title: "Failed to delete guide", variant: "destructive" });
    } finally {
      setDeleteId(null);
    }
  };

  const filteredGuides = (guides || []).filter((g: any) => {
    const term = search.toLowerCase();
    return (
      (g.main_title || "Untitled").toLowerCase().includes(term) ||
      (g.start_url || "").toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-8 p-6">
      {!!generatingId && (
        <FullPageLoader 
          text="Preparing Download" 
          subtext="Please wait while we generate your document..." 
        />
      )}
      <div className="flex items-center justify-between">
        <div>
            <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
              <Monitor className="h-8 w-8 text-primary" />
              On-Screen Guides
            </h1>
            <p className="text-muted-foreground mt-2">
                Manage your on-screen guides and interactive walkthroughs.
            </p>
        </div>
        <Button onClick={() => navigate("/guide/ai-docs")} className="gap-2 bg-purple-600 hover:bg-purple-700">
            <Sparkles className="h-4 w-4" />
            Generate Guide AI
        </Button>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input 
                placeholder="Search guides..." 
                value={search} 
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
            />
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Title</TableHead>
                        <TableHead>Steps</TableHead>
                        <TableHead>Start URL</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {isLoading ? (
                        <TableRow>
                            <TableCell colSpan={4} className="h-24 text-center">
                                <Spinner className="mx-auto" size="md" />
                            </TableCell>
                        </TableRow>
                    ) : filteredGuides.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                                No guides found. Create one to get started.
                            </TableCell>
                        </TableRow>
                    ) : (
                        filteredGuides.map((guide: any) => (
                            <TableRow key={guide.id}>
                                <TableCell className="font-medium">
                                    {guide.main_title || "Untitled Guide"}
                                    {guide.main_description && (
                                        <p className="text-xs text-muted-foreground truncate max-w-[300px]">
                                            {guide.main_description}
                                        </p>
                                    )}
                                </TableCell>
                                <TableCell>
                                    <Badge variant="secondary">{guide.total_steps} Steps</Badge>
                                </TableCell>
                                <TableCell className="text-muted-foreground text-sm max-w-[200px] truncate">
                                    {guide.start_url}
                                </TableCell>
                                <TableCell className="text-right">
                                    <div className="flex items-center justify-end gap-2">
                                        <Button 
                                            variant="ghost" 
                                            size="icon"
                                            onClick={() => handleDownloadClick(guide.id)}
                                            title="Generate & Download Doc"
                                            disabled={generatingId === guide.id}
                                        >
                                            {generatingId === guide.id ? (
                                                <Spinner size="sm" variant="primary" />
                                            ) : (
                                                <Download className="h-4 w-4 text-muted-foreground hover:text-primary" />
                                            )}
                                        </Button>
                                        <Button 
                                            variant="ghost" 
                                            size="icon"
                                            onClick={() => setPreviewId(guide.id)}
                                            title="Preview"
                                        >
                                            <Eye className="h-4 w-4 text-muted-foreground hover:text-primary" />
                                        </Button>
                                        <Button 
                                            variant="ghost" 
                                            size="icon"
                                            onClick={() => navigate(`/on-screen/session/${guide.id}/review`)}
                                            title="Edit"
                                        >
                                            <Edit className="h-4 w-4 text-muted-foreground hover:text-primary" />
                                        </Button>
                                        <Button 
                                            variant="ghost" 
                                            size="icon"
                                            onClick={() => setDeleteId(guide.id)}
                                            title="Delete"
                                        >
                                            <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                                        </Button>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>
        </CardContent>
      </Card>

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the guide and all its steps.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {previewId && (
        <OnScreenGuidePreviewModal 
            sessionId={previewId} 
            onClose={() => setPreviewId(null)} 
        />
      )}

      <DownloadGuideDialog 
        open={downloadDialogOpen} 
        onOpenChange={setDownloadDialogOpen} 
        onDownload={handleDownloadFormat}
        isDownloading={!!generatingId}
      />
      <DownloadSuccessDialog
        open={downloadSuccessOpen}
        onOpenChange={setDownloadSuccessOpen}
        url={downloadSuccessData.url}
        format={downloadSuccessData.format}
      />
    </div>
  );
};
