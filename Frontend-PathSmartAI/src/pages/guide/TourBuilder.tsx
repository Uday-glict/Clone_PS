import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { CheckCircle, Monitor } from "lucide-react";
import { 
  ArrowLeft, 
  Save, 
  Eye, 
  Plus,
  GripVertical,
  Trash2,
  Zap,
  ArrowRight,
  RotateCcw,
  Check,
  Crosshair,
  Edit
} from "lucide-react";
import { DndContext, DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ModeSelector } from "@/components/TourSettings/ModeSelector";
import { AIDescriptionMode } from "@/components/TourSettings/AIDescriptionMode";
import { LearningMode } from "@/components/TourSettings/LearningMode";
import { AdvancedSettings } from "@/components/TourSettings/AdvancedSettings";
import { BuildFromContentMode } from "@/components/TourSettings/BuildFromContentMode";
import { BuildFromSpeechMode } from "@/components/TourSettings/BuildFromSpeechMode";
import { ConfigPreview } from "@/components/TourSettings/ConfigPreview";
import { StepBuildingAnimation } from "@/components/TourSettings/StepBuildingAnimation";
import { PreviewPanel } from "@/components/TourBuilder/PreviewPanel";
import { StepPreviewGrid } from "@/components/TourBuilder/StepPreviewGrid";
import { PathwiseCopilot, AISuggestButton } from "@/components/TourBuilder/PathwiseCopilot";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getProductById, getProductsByUser, createTour, getTourById, updateTour, analyzeGuide, bulkCreateTourSteps, getTourSteps } from "@/lib/api";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { DownloadGuideDialog } from "@/components/DownloadGuideDialog";
import { DownloadSuccessDialog } from "@/components/DownloadSuccessDialog";
import { downloadGuide } from "@/lib/download-helper";
import { Download } from "lucide-react";
import { FullPageLoader } from "@/components/common/Loader";
 

export default function TourBuilder() {
  const navigate = useNavigate();
  const location = useLocation();
  const { productId, id } = useParams();
  const [step, setStep] = useState(1);
  const [multiPage, setMultiPage] = useState(false);
  const [selectedMode, setSelectedMode] = useState<string>("");
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [configuredModes, setConfiguredModes] = useState<string[]>([]);
  const [isBuilding, setIsBuilding] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [targetUrl, setTargetUrl] = useState("");
  const [tourName, setTourName] = useState("");
  const [tourGoal, setTourGoal] = useState("");
  const [previewCollapsed, setPreviewCollapsed] = useState(() => {
    const saved = localStorage.getItem("pathwise-preview-collapsed");
    return saved ? JSON.parse(saved) : false;
  });
  const [tourSteps, setTourSteps] = useState<Array<{
    id: number;
    title: string;
    description: string;
    selector?: string;
    targetUrl?: string;
    displayType?: string;
    method?: string;
    cfg?: { selector_type: string; primary_selector: string; fallback_selectors: string[]; confidence?: number };
  }>>([]);
  const [version, setVersion] = useState<"draft" | "active">("draft");
  const [publishOpen, setPublishOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string | undefined>(productId);
  const [selectedProductName, setSelectedProductName] = useState<string>("");
  const isStepsMode = location.pathname.includes("/steps/");
  const [isStepWizardOpen, setIsStepWizardOpen] = useState(false);
  const [stepWizardStep, setStepWizardStep] = useState<1 | 2>(1);
  const [wizardTitle, setWizardTitle] = useState("");
  const [wizardDesc, setWizardDesc] = useState("");
  const [wizardType, setWizardType] = useState("tooltip");
  const [wizardTargetUrl, setWizardTargetUrl] = useState("");
  const [wizardMethod, setWizardMethod] = useState("ai");
  const [lastSelector, setLastSelector] = useState("");
  const [lastLocator, setLastLocator] = useState<{ selector_type: string; primary_selector: string; fallback_selectors: string[]; confidence?: number } | undefined>(undefined);
  const [pinMode, setPinMode] = useState(false);
  const [highlightPoint, setHighlightPoint] = useState<{ x: number; y: number } | undefined>(undefined);
  const [aiCoordinates, setAiCoordinates] = useState<string | undefined>(undefined);
  const iframeContainerRef = useRef<HTMLDivElement>(null);
  const [editingSteps, setEditingSteps] = useState<Record<number, boolean>>({});
  const [listPinById, setListPinById] = useState<Record<number, boolean>>({});
  const [listPreviewCollapsedById, setListPreviewCollapsedById] = useState<Record<number, boolean>>({});
  const [downloadDialogOpen, setDownloadDialogOpen] = useState(false);
  const [downloadSuccessOpen, setDownloadSuccessOpen] = useState(false);
  const [downloadSuccessData, setDownloadSuccessData] = useState<{ url: string; format: string }>({ url: "", format: "" });
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (isStepsMode && tourSteps.length === 0) {
      setIsStepWizardOpen(true);
      setStepWizardStep(1);
      setWizardTitle("");
      setWizardDesc("");
      setWizardType("tooltip");
      setWizardTargetUrl(((location.state as any)?.targetUrl || targetUrl || ""));
      setWizardMethod("ai");
    }
  }, [isStepsMode]);
  useEffect(() => {
    const st = location.state as unknown as { openSteps?: boolean };
    if (!isStepsMode && st && st.openSteps) {
      setShowSteps(true);
      setStep(3);
      setIsStepWizardOpen(false);
      const loadSteps = async () => {
        if (!id) return;
        try {
          const res = await getTourSteps(id);
          type ApiStep = {
            title?: string;
            description?: string;
            step_order?: number;
            target_url?: string;
            display_type?: string;
            method_describe?: string;
            display_css?: {
              confidence?: number;
              selector_type?: "css" | "xpath";
              primary_selector?: string;
              fallback_selectors?: string[];
            };
          };
          const payload = res.data as unknown as { status?: boolean; message?: string; data?: ApiStep[] } | ApiStep[];
          const list: ApiStep[] = Array.isArray((payload as any)?.data)
            ? ((payload as any).data as ApiStep[])
            : Array.isArray(payload)
            ? (payload as ApiStep[])
            : [];
          const sorted = [...list].sort((a: ApiStep, b: ApiStep) => (a?.step_order || 0) - (b?.step_order || 0));
          const mapped = sorted.map((s: ApiStep, idx: number) => ({
            id: idx + 1,
            title: s.title || `Step ${idx + 1}`,
            description: s.description || "",
            selector: s.display_css?.primary_selector || "",
            targetUrl: s.target_url || targetUrl || "",
            displayType: s.display_type || "tooltip",
            method: s.method_describe || "ai_describe",
            cfg: s.display_css
              ? {
                  selector_type: s.display_css.selector_type || "css",
                  primary_selector: s.display_css.primary_selector || "",
                  fallback_selectors: Array.isArray(s.display_css.fallback_selectors) ? s.display_css.fallback_selectors : [],
                  confidence: s.display_css.confidence,
                }
              : undefined,
          }));
          setTourSteps(mapped);
        } catch {
          setTourSteps([]);
        }
      };
      loadSteps();
    }
  }, [location.state, isStepsMode, id, targetUrl]);

  useQuery({
    queryKey: ["product", selectedProductId || productId, "for-tour"],
    enabled: !!(selectedProductId || productId),
    queryFn: async () => {
      const pid = selectedProductId || productId!;
      const res = await getProductById(pid);
      const payload = res.data as any;
      const p = Array.isArray(payload?.data) ? payload.data[0] : payload?.data || payload;
      if (p?.target_url) setTargetUrl(p.target_url);
      else if (p?.targetUrl && !targetUrl) setTargetUrl(p.targetUrl);
      if (p?.product_name) setSelectedProductName(p.product_name);
      else if (p?.name) setSelectedProductName(p.name);
      return p;
    },
  });

  useQuery({
    queryKey: ["tour","by-id", id],
    enabled: !!id,
    queryFn: async () => {
      const res = await getTourById(id!);
      const payload = res.data as any;
      const t = Array.isArray(payload?.data) ? payload.data[0] : payload?.data || payload;
      if (!isStepsMode) {
        if (t?.tour_name) setTourName(t.tour_name);
        if (t?.tour_goal) setTourGoal(t.tour_goal);
      }
      if (t?.product_id) setSelectedProductId(t.product_id);
      return t;
    },
  });

  // Intentionally do NOT fetch steps in Add Steps mode
  // Add Steps should open the wizard and proceed step-by-step

  const { data: products } = useQuery({
    queryKey: ["products","for-tour","by-user"],
    queryFn: async () => {
      const userId = localStorage.getItem("auth_user_id") || "";
      if (!userId) {
        return [
          { id: "prod_1", name: "Core App" },
          { id: "prod_2", name: "Admin Portal" },
        ];
      }
      const res = await getProductsByUser(userId);
      const payload = res.data as any;
      const list = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : [];
      return list.map((p: any) => ({ id: p.id || p.product_id, name: p.product_name || p.name, target_url: p.target_url }));
    },
  });

  const handleProductChange = async (value: string) => {
    setSelectedProductId(value);
    try {
      const res = await getProductById(value);
      const payload = res.data as any;
      const p = Array.isArray(payload?.data) ? payload.data[0] : payload?.data || payload;
      setSelectedProductName(p?.product_name || p?.name || value);
      if (p?.target_url) setTargetUrl(p.target_url);
      else if (p?.targetUrl) setTargetUrl(p.targetUrl);
    } catch {
      setSelectedProductName(value);
    }
  };

  const handleModeSelect = (mode: string) => {
    setSelectedMode(mode);
    setIsSheetOpen(true);
  };

  const handleSaveConfig = () => {
    if (selectedMode && !configuredModes.includes(selectedMode)) {
      setConfiguredModes([...configuredModes, selectedMode]);
    }
    setIsSheetOpen(false);
    if (!isStepsMode) {
      handleProceedToStep3();
    }
  };

  const handleCancelConfig = () => {
    setIsSheetOpen(false);
  };

  const handleResetMode = (mode: string) => {
    setConfiguredModes(configuredModes.filter(m => m !== mode));
  };

  const handleProceedToStep3 = () => {
    setIsBuilding(true);
  };

  const handleBuildingComplete = () => {
    setIsBuilding(false);
    setShowSteps(true);
    setStep(3);
    
    // Generate steps based on configured mode
    const generatedSteps = [
      {
        id: 1,
        title: "Welcome to the Dashboard",
        description: "This is your main workspace where you can access all features",
        selector: ".dashboard-main",
        targetUrl: targetUrl,
        displayType: "tooltip"
      },
      {
        id: 2,
        title: "Navigation Menu",
        description: "Use this menu to navigate between different sections",
        selector: ".nav-menu",
        targetUrl: targetUrl,
        displayType: "tooltip"
      },
      {
        id: 3,
        title: "Complete Your Profile",
        description: "Fill in your profile information to get started",
        selector: ".profile-section",
        targetUrl: targetUrl,
        displayType: "modal"
      }
    ];
    setTourSteps(generatedSteps);
  };

  const handleSaveTour = async () => {
    const uid = localStorage.getItem("auth_user_id") || "";
    const pid = selectedProductId || productId || "";
    if (!uid || !pid || !tourName || !tourGoal) {
      toast({ title: "Missing fields", description: "Select product and fill name & goal", variant: "destructive" as any });
      return;
    }

    try {
      if (id && !isStepsMode) {
        const res = await updateTour(id, { product_id: pid, user_id: uid, tour_name: tourName, tour_goal: tourGoal, status: version, modified_by: uid });
        const payload = res.data as any;
        toast({ title: payload?.message || "Tour updated successfully", variant: "success" as any });
        return;
      }
      const res = await createTour({ product_id: pid, user_id: uid, tour_name: tourName, tour_goal: tourGoal });
      const payload = res.data as any;
      const newId = payload?.data?.o_tour_id || payload?.data?.id || payload?.id || tourName;
      toast({ title: payload?.message || "Tour created successfully", variant: "success" as any });
      navigate(`/guide/tours/${encodeURIComponent(newId)}/steps/new`);
    } catch (err: any) {
      const isUpdate = !!id && !isStepsMode;
      toast({ title: isUpdate ? "Update failed" : "Create failed", description: err?.response?.data?.message || err?.message || "Error", variant: "destructive" as any });
    }
  };

  const SortableItem = ({ stepData }: { stepData: { id: number; title: string; description: string; selector?: string; targetUrl?: string; displayType?: string; method?: string; cfg?: { selector_type: string; primary_selector: string; fallback_selectors: string[]; confidence?: number } } }) => {
    const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: stepData.id });
    const style = { transform: CSS.Transform.toString(transform), transition } as React.CSSProperties;
    const isEditing = !!editingSteps[stepData.id];
    const isCollapsed = !!listPreviewCollapsedById[stepData.id];
    const pinModeLocal = !!listPinById[stepData.id];
    const selectorLabelLocal = stepData.selector || stepData.cfg?.primary_selector || "";
    return (
      <div ref={setNodeRef} style={style} className="p-4 rounded-lg bg-muted/50 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button {...attributes} {...listeners} className="cursor-grab">
              <GripVertical className="h-5 w-5 text-muted-foreground" />
            </button>
            <Badge>Step {stepData.id}</Badge>
            {stepData.selector && (
              <Badge variant="outline" className="text-xs">
                {stepData.selector}
              </Badge>
            )}
            {stepData.cfg?.primary_selector && !stepData.selector && (
              <Badge variant="outline" className="text-xs">
                {stepData.cfg.primary_selector}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button 
              variant={isCollapsed ? "outline" : "outline"} 
              size="sm"
              onClick={() => setListPreviewCollapsedById({ ...listPreviewCollapsedById, [stepData.id]: !isCollapsed })}
              className="rounded-full"
            >
              <Monitor className="h-4 w-4 mr-2" />
              {isCollapsed ? "Show Preview" : "Hide Preview"}
            </Button>
            <Button 
              variant={pinModeLocal ? "default" : "outline"} 
              size="sm"
              onClick={() => setListPinById({ ...listPinById, [stepData.id]: !pinModeLocal })}
              className="rounded-full"
            >
              <Crosshair className="h-4 w-4 mr-2" />
              {pinModeLocal ? "Locating…" : "Locate"}
            </Button>
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => setEditingSteps({ ...editingSteps, [stepData.id]: !isEditing })}
              className="rounded-full"
            >
              <Edit className="h-4 w-4 mr-2" />
              {isEditing ? "Done" : "Edit"}
            </Button>
            <Button 
              variant="ghost" 
              size="icon"
              onClick={() => setTourSteps(tourSteps.filter(s => s.id !== stepData.id))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
        {isEditing ? (
          <>
            <div className="space-y-1">
              <Input 
                placeholder="Step title" 
                value={stepData.title}
                onChange={(e) => setTourSteps(tourSteps.map(s => 
                  s.id === stepData.id ? { ...s, title: e.target.value } : s
                ))}
              />
              <AISuggestButton 
                onSuggest={() => handleAISuggest("step title")} 
                label="Generate title"
              />
            </div>
            <div className="space-y-1">
              <Textarea 
                placeholder="Step description" 
                className="min-h-[80px]"
                value={stepData.description}
                onChange={(e) => setTourSteps(tourSteps.map(s => 
                  s.id === stepData.id ? { ...s, description: e.target.value } : s
                ))}
              />
              <AISuggestButton 
                onSuggest={() => handleAISuggest("step description")} 
                label="Generate description"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Target URL</Label>
                <Input 
                  placeholder="https://yourapp.com/page" 
                  value={stepData.targetUrl || ""}
                  onChange={(e) => setTourSteps(tourSteps.map(s => 
                    s.id === stepData.id ? { ...s, targetUrl: e.target.value } : s
                  ))}
                />
              </div>
              <div className="space-y-1">
                <Label>Display Type</Label>
                <Select value={stepData.displayType || "tooltip"} onValueChange={(v) => setTourSteps(tourSteps.map(s => s.id === stepData.id ? { ...s, displayType: v } : s))}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Choose display" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tooltip">Tooltip</SelectItem>
                    <SelectItem value="modal">Modal</SelectItem>
                    <SelectItem value="drawer">Drawer</SelectItem>
                    <SelectItem value="popover">Popover</SelectItem>
                    <SelectItem value="banner">Banner</SelectItem>
                    <SelectItem value="hotspot">Hotspot</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Method</Label>
                <Select value={stepData.method || "ai_describe"} onValueChange={(v) => setTourSteps(tourSteps.map(s => s.id === stepData.id ? { ...s, method: v } : s))}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Choose method" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ai_describe">AI Describe</SelectItem>
                    <SelectItem value="css_selector">CSS Selector</SelectItem>
                    <SelectItem value="manual">Manual</SelectItem>
                    <SelectItem value="content">From Content</SelectItem>
                    <SelectItem value="speech">From Speech</SelectItem>
                    <SelectItem value="learn_by_clicking">Learn by Clicking</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {stepData.cfg?.primary_selector && (
                <div className="space-y-1">
                  <Label>Detected Selector</Label>
                  <Input value={stepData.cfg.primary_selector} readOnly />
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Title</Label>
              <div className="text-sm font-medium">{stepData.title}</div>
            </div>
            <div className="space-y-1">
              <Label>Display</Label>
              <div className="text-sm">{stepData.displayType || "tooltip"}</div>
            </div>
            <div className="space-y-1">
              <Label>Method</Label>
              <div className="text-sm">{stepData.method || "ai_describe"}</div>
            </div>
            <div className="md:col-span-3 space-y-1">
              <Label>Description</Label>
              <div className="text-sm text-muted-foreground">{stepData.description}</div>
            </div>
            <div className="md:col-span-3 space-y-1">
              <Label>Target URL</Label>
              <div className="text-sm font-mono break-all">{stepData.targetUrl || ""}</div>
            </div>
          </div>
        )}
        {!isCollapsed && (
          <div className="rounded-lg border bg-background p-3">
            <PreviewPanel
              targetUrl={stepData.targetUrl || targetUrl}
              isCollapsed={false}
              onToggleCollapse={() => {}}
              configPreviewMode={selectedMode || (configuredModes.length ? configuredModes[0] : undefined)}
              tourName={tourName}
              tourGoal={tourGoal}
              multiPage={false}
              currentStep={3}
              inline
              pinMode={pinModeLocal}
              highlightPoint={undefined}
              selectorLabel={selectorLabelLocal}
              aiCoordinates={undefined}
              iframeContainerRef={iframeContainerRef}
              elementLocator={stepData.cfg ? { selector_type: stepData.cfg.selector_type, primary_selector: stepData.cfg.primary_selector, fallback_selectors: stepData.cfg.fallback_selectors } : undefined}
              onResolvedCoordinates={() => {}}
              onElementPicked={async (data) => {
                const { selector, details } = data;
                setListPinById({ ...listPinById, [stepData.id]: false });
                toast({ title: "Analyzing element...", description: "Refining selector with AI" });
                
                try {
                  const url = stepData.targetUrl || targetUrl || "";
                  const res = await analyzeGuide({ 
                    target_page_url: url, 
                    target_element_description: details,
                    selection_dom_snapshot: details 
                  });
                  const payload = res.data as any;
                  const loc = payload?.element_locator || payload?.data?.element_locator;
                  const finalSelector = loc?.primary_selector || payload?.selector || selector;
                  
                  setTourSteps(tourSteps.map(s => s.id === stepData.id ? { 
                    ...s, 
                    selector: finalSelector, 
                    cfg: { 
                      selector_type: loc?.selector_type || "css", 
                      primary_selector: finalSelector, 
                      fallback_selectors: Array.isArray(loc?.fallback_selectors) ? loc.fallback_selectors : [], 
                      confidence: loc?.confidence || 1.0
                    } 
                  } : s));
                  toast({ title: "Element analyzed", description: finalSelector });
                } catch (err: any) {
                   console.error("Analysis failed, using local selector", err);
                   // Fallback to local selector
                   setTourSteps(tourSteps.map(s => s.id === stepData.id ? { 
                    ...s, 
                    selector, 
                    cfg: { 
                      selector_type: "css", 
                      primary_selector: selector, 
                      fallback_selectors: [], 
                      confidence: 1.0 
                    } 
                  } : s));
                  toast({ title: "Analysis failed", description: "Using locally detected selector" });
                }
              }}
              onPinClick={async (pt) => {
                try {
                  const url = stepData.targetUrl || targetUrl || "";
                  const snapshot = JSON.stringify({ x: pt.x, y: pt.y });
                  const res = await analyzeGuide({ target_page_url: url, selection_dom_snapshot: snapshot });
                  const payload = res.data as any;
                  const loc = payload?.element_locator || payload?.data?.element_locator;
                  const selector = loc?.primary_selector || payload?.selector || "";
                  if (selector) {
                    setTourSteps(tourSteps.map(s => s.id === stepData.id ? { 
                      ...s, 
                      selector, 
                      cfg: { 
                        selector_type: loc?.selector_type || "css", 
                        primary_selector: selector, 
                        fallback_selectors: Array.isArray(loc?.fallback_selectors) ? loc.fallback_selectors : [], 
                        confidence: loc?.confidence 
                      } 
                    } : s));
                  }
                  toast({ title: payload?.message || "Element located", description: selector });
                } catch (err: any) {
                  toast({ title: "Analyze failed", description: err?.response?.data?.message || err?.message || "Error", variant: "destructive" as any });
                }
              }}
            />
          </div>
        )}
      </div>
    );
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = tourSteps.findIndex(s => s.id === active.id);
    const newIndex = tourSteps.findIndex(s => s.id === over.id);
    const reordered = [...tourSteps];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);
    setTourSteps(reordered.map((s, i) => ({ ...s, id: i + 1 })));
  };

  const handleTogglePreview = () => {
    const newState = !previewCollapsed;
    setPreviewCollapsed(newState);
    localStorage.setItem("pathwise-preview-collapsed", JSON.stringify(newState));
  };

  const handleDownloadFormat = async (format: 'pdf' | 'docs365' | 'docs360' | 'html') => {
    // For all formats, we need a saved tour ID
    if (!id) {
        setDownloadDialogOpen(false);
        toast({ title: "Save Required", description: `Please save the tour first to export as ${format.toUpperCase()}.`, variant: "destructive" });
        return;
    }

    const userId = localStorage.getItem("auth_user_id");
    if (!userId) {
         toast({ title: "Error", description: "User ID not found", variant: "destructive" });
         return;
    }

    setDownloadDialogOpen(false);

    await downloadGuide({
        guideId: id,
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
      },
      onSuccess: (url) => {
           setDownloadSuccessData({ url, format });
           setDownloadSuccessOpen(true);
      }
    });
  };

  const handleAISuggest = (field: string) => {
    toast({
      title: "AI generating suggestion...",
      description: `Analyzing context for ${field}`,
    });
  };

  const getModeTitle = (mode: string) => {
    const titles: Record<string, string> = {
      ai: "AI Describe Configuration",
      click: "Learn by Clicking Configuration",
      manual: "Manual Selector Configuration",
      content: "Build from Content Configuration",
      speech: "Build from Speech Configuration"
    };
    return titles[mode] || "Configuration";
  };

  const previewUrl = isStepWizardOpen && (wizardTargetUrl || targetUrl) ? (wizardTargetUrl || targetUrl) : targetUrl;

  return (
    <div className="min-h-screen flex w-full">
      {isExporting && (
        <FullPageLoader 
          text="Preparing Download" 
          subtext="Please wait while we generate your document..." 
        />
      )}
      {/* Main Content */}
      <div className="flex-1 overflow-auto">
        <div className="space-y-6 animate-fade-in p-6">
          <div className="flex items-start justify-between gap-8">
            <div className="flex items-start gap-4 flex-1">
              <Button variant="ghost" size="icon" onClick={() => navigate("/guide/tours")} className="mt-1">
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <div className="flex-1">
                <h1 className="text-3xl font-bold text-foreground">{isStepsMode ? "Add Steps" : "Tour Builder"}</h1>
                <p className="text-muted-foreground mt-1">Create a new product tour{selectedProductName ? ` for ${selectedProductName}` : ""}</p>
                <div className="flex items-center gap-2 mt-2">
                  <Badge variant={version === "active" ? "default" : "secondary"}>{version}</Badge>
                  <Button variant="outline" size="sm" onClick={() => setVersion(version === "draft" ? "active" : "draft")}>
                    Switch Version
                  </Button>
                  {selectedProductName && (
                    <Badge variant="outline">Product: {selectedProductName}</Badge>
                  )}
                  {tourName && (
                    <Badge variant="outline">Tour: {tourName}</Badge>
                  )}
                </div>
                <div className="flex gap-4 mt-6">
                  {[1, 2, 3].map((s) => (
                    <div
                      key={s}
                      className={`flex-1 h-2 rounded-full transition-colors ${
                        s <= step ? "bg-primary" : "bg-muted"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="flex gap-3">
              <Button 
                variant="outline" 
                onClick={handleTogglePreview}
                className={previewCollapsed ? "border-primary text-primary" : "border-accent text-accent hover:bg-accent/10"}
              >
                <Monitor className="mr-2 h-4 w-4" />
                {previewCollapsed ? "Show Preview" : "Preview On"}
              </Button>
              <Button variant="outline" onClick={() => setDownloadDialogOpen(true)}>
                <Download className="mr-2 h-4 w-4" />
                Download
              </Button>
              <Button variant="outline" onClick={() => setPublishOpen(true)}>
                Publish Draft
              </Button>
              
            </div>
          </div>

      {step === 1 && !isStepsMode && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Step 1: Tour Definition</CardTitle>
                <div className="flex items-center gap-3">
                  <div className="text-sm text-muted-foreground">Fill details and click Save Tour</div>
                </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label>Product</Label>
              <Select value={selectedProductId} onValueChange={handleProductChange}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a product" />
                </SelectTrigger>
                <SelectContent>
                  {(Array.isArray(products) ? products : []).map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>{p.name || p.id}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="tour-name">Tour Name</Label>
              <Input 
                id="tour-name" 
                placeholder="e.g., Welcome Tour"
                value={tourName}
                onChange={(e) => setTourName(e.target.value)}
              />
              <AISuggestButton 
                onSuggest={() => handleAISuggest("tour name")} 
                label="Suggest with AI"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="tour-goal">Tour Goal</Label>
              <Input 
                id="tour-goal" 
                placeholder="e.g., Complete profile setup"
                value={tourGoal}
                onChange={(e) => setTourGoal(e.target.value)}
              />
              <AISuggestButton 
                onSuggest={() => handleAISuggest("tour goal")} 
                label="Suggest with AI"
              />
            </div>

            
            <div className="flex justify-end mt-2">
              <Button onClick={handleSaveTour} className="bg-primary hover:bg-primary/90">
                <Save className="mr-2 h-4 w-4" />
                Save Tour
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && !isStepsMode && (
        <>
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Step 2: Choose Anchor Placement Method</CardTitle>
                <div className="flex gap-3">
                  <Button 
                    variant="ghost" 
                    size="sm"
                    onClick={() => {
                      setConfiguredModes([]);
                      setSelectedMode("");
                    }}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Clear
                  </Button>
                  <Button variant="outline" onClick={() => setStep(1)} className="border-accent text-accent hover:bg-accent/10">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                  </Button>
                  
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <ModeSelector 
                selectedMode={selectedMode} 
                onSelectMode={handleModeSelect}
                configuredModes={configuredModes}
                onRemoveMode={handleResetMode}
              />
              
              {configuredModes.length > 0 && (
                <div className="mt-6 p-4 rounded-lg bg-primary/5 border border-primary/20">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        Configured: <span className="text-primary">{getModeTitle(configuredModes[0])}</span>
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        You can update the configuration by clicking on the method card again
                      </p>
                    </div>
                    <Button 
                      variant="ghost" 
                      size="sm"
                      onClick={() => handleResetMode(configuredModes[0])}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <RotateCcw className="mr-2 h-4 w-4" />
                      Reset
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
            <SheetContent 
              side="right" 
              className="w-[95vw] sm:w-[95vw] max-w-[1600px] sm:max-w-[1600px] overflow-hidden bg-background border-l border-border shadow-xl p-0"
            >
              <div className="flex flex-col h-full">
                {/* Header */}
                <div className="flex-shrink-0 px-8 py-6 border-b border-border/70 bg-background">
                  <SheetTitle className="text-2xl font-semibold text-foreground mb-2">
                    {getModeTitle(selectedMode)}
                  </SheetTitle>
                  <p className="text-sm text-muted-foreground">
                    Configure how elements will be anchored in your tour
                  </p>
                </div>

                {/* Main Content Area */}
                <div className="flex-1 overflow-hidden">
                  <div className="grid grid-cols-1 gap-0 h-full">
                    <div className="overflow-y-auto px-8 py-6">
                      {selectedMode === "ai" && (
                        <AIDescriptionMode 
                          onSave={handleSaveConfig} 
                          onCancel={handleCancelConfig}
                        />
                      )}
                      {selectedMode === "click" && (
                        <LearningMode 
                          onSave={handleSaveConfig} 
                          onCancel={handleCancelConfig}
                        />
                      )}
                      {selectedMode === "manual" && (
                        <AdvancedSettings 
                          onSave={handleSaveConfig} 
                          onCancel={handleCancelConfig}
                        />
                      )}
                      {selectedMode === "content" && (
                        <BuildFromContentMode 
                          onSave={handleSaveConfig} 
                          onCancel={handleCancelConfig}
                        />
                      )}
                      {selectedMode === "speech" && (
                        <BuildFromSpeechMode 
                          onSave={handleSaveConfig} 
                          onCancel={handleCancelConfig}
                        />
                      )}
                    </div>
                    
                    
                  </div>
                </div>

                {/* Sticky Footer */}
                <div className="flex-shrink-0 px-8 py-4 border-t border-border bg-background/90 backdrop-blur-sm">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex gap-2">
                      <Button 
                        variant="outline" 
                        onClick={handleCancelConfig}
                        className="min-w-[120px]"
                      >
                        Cancel
                      </Button>
                      <Button 
                        variant="ghost"
                        onClick={() => handleResetMode(selectedMode)}
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete Configuration
                      </Button>
                    </div>
                    <Button 
                      onClick={handleSaveConfig}
                      className="min-w-[160px] bg-primary hover:bg-primary/90"
                    >
                      <Check className="mr-2 h-4 w-4" />
                      Save & Continue
                    </Button>
                  </div>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </>
      )}

      {isBuilding && <StepBuildingAnimation onComplete={handleBuildingComplete} />}

      <DownloadGuideDialog 
        open={downloadDialogOpen} 
        onOpenChange={setDownloadDialogOpen} 
        onDownload={handleDownloadFormat}
        isDownloading={isExporting}
      />
      <DownloadSuccessDialog
        open={downloadSuccessOpen}
        onOpenChange={setDownloadSuccessOpen}
        url={downloadSuccessData.url}
        format={downloadSuccessData.format}
      />

      {((isStepsMode && true) || (step === 3 && showSteps)) && (
          <Card className="animate-fade-in">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Step 3: Configure Tour Steps</CardTitle>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setStep(2)} className="border-accent text-accent hover:bg-accent/10">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                  </Button>
                  <Button className="bg-primary" onClick={async () => {
                    try {
                      const pid = selectedProductId || productId || "";
                      const tourId = id || "";
                      const st = location.state as any;
                      const uid = (st?.userId) || (localStorage.getItem("auth_user_id") || "");
                      if (!pid || !tourId || !uid) {
                        toast({ title: "Missing product, tour id, or user id", variant: "destructive" as any });
                        return;
                      }
                      const payloadSteps = tourSteps.map(s => ({
                        title: s.title,
                        description: s.description,
                        target_url: (s.targetUrl || targetUrl || "").replace(/`/g, "").trim(),
                        method: (s.method === "ai" ? "ai_describe" : s.method) || "ai_describe",
                        display_type: s.displayType || "tooltip",
                        cfg: s.cfg || { selector_type: "css", primary_selector: s.selector || "", fallback_selectors: [] },
                      }));
                      const res = await bulkCreateTourSteps(tourId, uid, { product_id: pid, steps: payloadSteps });
                      const payload = res.data as any;
                      toast({ title: payload?.message || "Tour steps created successfully", variant: "success" as any });
                    } catch (err: any) {
                      toast({ title: "Save steps failed", description: err?.response?.data?.message || err?.message || "Error", variant: "destructive" as any });
                    }
                  }}>Save All Steps</Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
            {isStepWizardOpen && (
              <div className="grid grid-cols-1 gap-4">
                <div className="overflow-y-auto px-2 lg:px-0 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold">Create Step</h3>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">{stepWizardStep === 1 ? "Details" : "Method"}</span>
                      <div className="flex items-center gap-1">
                        <div className={`h-2 w-10 rounded-full ${stepWizardStep >= 1 ? "bg-primary" : "bg-muted"}`} />
                        <div className={`h-2 w-10 rounded-full ${stepWizardStep >= 2 ? "bg-primary" : "bg-muted"}`} />
                      </div>
                    </div>
                  </div>
                  {stepWizardStep === 1 && (
                    <>
                      <div className="space-y-2 rounded-xl border border-border bg-background/60 p-4 shadow-sm">
                        <Label>Title</Label>
                        <Input className="rounded-xl" value={wizardTitle} onChange={(e) => setWizardTitle(e.target.value)} placeholder="Enter step title" />
                      </div>
                      <div className="space-y-2 rounded-xl border border-border bg-background/60 p-4 shadow-sm">
                        <Label>Description</Label>
                        <Textarea className="rounded-xl min-h-[92px]" value={wizardDesc} onChange={(e) => setWizardDesc(e.target.value)} placeholder="Add description" />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-2 rounded-xl border border-border bg-background/60 p-4 shadow-sm">
                          <Label>Display Type</Label>
                          <Select value={wizardType} onValueChange={setWizardType}>
                            <SelectTrigger className="w-full rounded-xl"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="tooltip">Tooltip</SelectItem>
                              <SelectItem value="modal">Modal</SelectItem>
                              <SelectItem value="drawer">Drawer</SelectItem>
                              <SelectItem value="popover">Popover</SelectItem>
                              <SelectItem value="banner">Banner</SelectItem>
                              <SelectItem value="hotspot">Hotspot</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2 rounded-xl border border-border bg-background/60 p-4 shadow-sm">
                          <Label>Target URL</Label>
                          <Input className="rounded-xl" value={wizardTargetUrl} onChange={(e) => setWizardTargetUrl(e.target.value)} placeholder="https://yourapp.com/page" />
                        </div>
                      </div>
                      <div className="flex justify-end gap-3">
                        <Button variant="outline" className="rounded-full" onClick={() => setIsStepWizardOpen(false)}>Cancel</Button>
                        <Button className="bg-primary rounded-full" disabled={!wizardTitle || !wizardTargetUrl} onClick={() => setStepWizardStep(2)}>Next</Button>
                      </div>
                    </>
                  )}
                  {stepWizardStep === 2 && (
                    <>
                      <Tabs value={wizardMethod} onValueChange={(v) => { setWizardMethod(v); setPinMode(false); }}>
                        <TabsList className="rounded-full bg-muted p-1">
                          <TabsTrigger className="rounded-full data-[state=active]:bg-background data-[state=active]:text-foreground" value="ai_describe">AI Describe</TabsTrigger>
                          <TabsTrigger className="rounded-full data-[state=active]:bg-background data-[state=active]:text-foreground" value="css_selector">CSS Selector</TabsTrigger>
                          <TabsTrigger className="rounded-full data-[state=active]:bg-background data-[state=active]:text-foreground" value="speech">Speech</TabsTrigger>
                          <TabsTrigger className="rounded-full data-[state=active]:bg-background data-[state=active]:text-foreground" value="manual">Manual</TabsTrigger>
                          <TabsTrigger className="rounded-full data-[state=active]:bg-background data-[state=active]:text-foreground" value="content">Content</TabsTrigger>
                          <TabsTrigger className="rounded-full data-[state=active]:bg-background data-[state=active]:text-foreground" value="learn_by_clicking">Learn by Clicking</TabsTrigger>
                        </TabsList>
                        <TabsContent value="ai_describe"><AIDescriptionMode onSave={() => setIsStepWizardOpen(false)} onCancel={() => setIsStepWizardOpen(false)} onLocate={async (desc) => {
                          try {
                            const url = wizardTargetUrl || targetUrl;
                            const res = await analyzeGuide({ target_page_url: url, target_element_description: desc, selection_dom_snapshot: "" });
                            const payload = res.data as any;
                            const loc = payload?.element_locator || payload?.data?.element_locator;
                            const selector = loc?.primary_selector || payload?.selector || "";
                            setLastSelector(selector);
                            if (loc) setLastLocator({ selector_type: loc.selector_type || "css", primary_selector: selector, fallback_selectors: Array.isArray(loc.fallback_selectors) ? loc.fallback_selectors : [], confidence: loc.confidence });
                            const coords = loc?.coordinates || payload?.coordinates;
                            setAiCoordinates(typeof coords === 'string' ? coords : undefined);
                            setHighlightPoint(undefined);
                            toast({ title: payload?.message || "Element located", description: selector });
                          } catch (err: any) {
                            toast({ title: "Analyze failed", description: err?.response?.data?.message || err?.message || "Error", variant: "destructive" as any });
                          }
                        }} /></TabsContent>
                        <TabsContent value="css_selector"><AdvancedSettings onSave={() => setIsStepWizardOpen(false)} onCancel={() => setIsStepWizardOpen(false)} onEnablePin={() => setPinMode(true)} onValidateSelector={(sel) => setLastSelector(sel)} /></TabsContent>
                        <TabsContent value="speech"><div className="p-4 rounded-xl border"><p className="text-sm">Coming soon</p><Button className="mt-2" variant="outline" onClick={() => toast({ title: "Coming soon" })}>Close</Button></div></TabsContent>
                        <TabsContent value="manual"><div className="p-4 rounded-xl border"><p className="text-sm">Coming soon</p><Button className="mt-2" variant="outline" onClick={() => toast({ title: "Coming soon" })}>Close</Button></div></TabsContent>
                        <TabsContent value="content"><div className="p-4 rounded-xl border"><p className="text-sm">Coming soon</p><Button className="mt-2" variant="outline" onClick={() => toast({ title: "Coming soon" })}>Close</Button></div></TabsContent>
                        <TabsContent value="learn_by_clicking"><div className="p-4 rounded-xl border"><p className="text-sm">Coming soon</p><Button className="mt-2" variant="outline" onClick={() => toast({ title: "Coming soon" })}>Close</Button></div></TabsContent>
                      </Tabs>
                      <div className="mt-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span className="font-medium">Preview URL:</span>
                            <span className="truncate max-w-[420px]">{(wizardTargetUrl || targetUrl || "").trim() || "-"}</span>
                          </div>
                          <Button
                            variant={pinMode ? "default" : "outline"}
                            size="sm"
                            className="rounded-full"
                            onClick={() => setPinMode(!pinMode)}
                          >
                            {pinMode ? "Pointer Locate: On" : "Enable Pointer Locate"}
                          </Button>
                        </div>
                        <PreviewPanel
                          targetUrl={wizardTargetUrl || targetUrl}
                          isCollapsed={false}
                          onToggleCollapse={() => {}}
                          configPreviewMode={selectedMode || (configuredModes.length ? configuredModes[0] : undefined)}
                          tourName={tourName}
                          tourGoal={tourGoal}
                          multiPage={multiPage}
                          currentStep={2}
                          inline
                          pinMode={pinMode}
                          onElementPicked={async (data) => {
                            const { selector, details } = data;
                            setPinMode(false);
                            toast({ title: "Analyzing element...", description: "Refining selector with AI" });

                            try {
                                const url = wizardTargetUrl || targetUrl || "";
                                const res = await analyzeGuide({ 
                                    target_page_url: url, 
                                    target_element_description: details,
                                    selection_dom_snapshot: details 
                                });
                                const payload = res.data as any;
                                const loc = payload?.element_locator || payload?.data?.element_locator;
                                const finalSelector = loc?.primary_selector || payload?.selector || selector;
                                
                                setLastSelector(finalSelector);
                                if (loc) {
                                    setLastLocator({ 
                                        selector_type: loc.selector_type || "css", 
                                        primary_selector: finalSelector, 
                                        fallback_selectors: Array.isArray(loc.fallback_selectors) ? loc.fallback_selectors : [], 
                                        confidence: loc.confidence 
                                    });
                                } else {
                                     // Fallback if AI returns no specific locator structure but maybe just selector
                                     setLastLocator({ selector_type: "css", primary_selector: finalSelector, fallback_selectors: [], confidence: 1.0 });
                                }

                                const coords = loc?.coordinates || payload?.coordinates;
                                if (coords) {
                                    setAiCoordinates(typeof coords === 'string' ? coords : undefined);
                                } else {
                                    // Try to parse from local details if AI didn't return coords
                                    const coordsMatch = details.match(/Coordinates: (.*)/);
                                    if (coordsMatch) {
                                        setAiCoordinates(coordsMatch[1]);
                                    }
                                }
                                toast({ title: "Element analyzed", description: finalSelector });
                            } catch (err) {
                                console.error("Analysis failed", err);
                                // Fallback to local
                                setLastSelector(selector);
                                setLastLocator({ selector_type: "css", primary_selector: selector, fallback_selectors: [], confidence: 1.0 });
                                const coordsMatch = details.match(/Coordinates: (.*)/);
                                if (coordsMatch) {
                                    setAiCoordinates(coordsMatch[1]);
                                }
                                toast({ title: "Analysis failed", description: "Using locally detected selector" });
                            }
                          }}
                          onPinClick={async (pt) => {
                            try {
                              setHighlightPoint(pt);
                              const url = wizardTargetUrl || targetUrl;
                              const snapshot = JSON.stringify({ x: pt.x, y: pt.y });
                              const res = await analyzeGuide({ target_page_url: url, selection_dom_snapshot: snapshot });
                              const payload = res.data as any;
                              const loc = payload?.element_locator || payload?.data?.element_locator;
                              const selector = loc?.primary_selector || payload?.selector || "";
                              setLastSelector(selector);
                              if (loc) setLastLocator({ selector_type: loc.selector_type || "css", primary_selector: selector, fallback_selectors: Array.isArray(loc.fallback_selectors) ? loc.fallback_selectors : [], confidence: loc.confidence });
                              const coords = loc?.coordinates || payload?.coordinates;
                              setAiCoordinates(typeof coords === 'string' ? coords : undefined);
                              toast({ title: payload?.message || "Pin analyzed", description: selector });
                            } catch (err: any) {
                              toast({ title: "Analyze failed", description: err?.response?.data?.message || err?.message || "Error", variant: "destructive" as any });
                            }
                          }}
                          highlightPoint={highlightPoint}
                          selectorLabel={lastSelector}
                          aiCoordinates={aiCoordinates}
                          iframeContainerRef={iframeContainerRef}
                          elementLocator={lastLocator ? { selector_type: lastLocator.selector_type, primary_selector: lastLocator.primary_selector, fallback_selectors: lastLocator.fallback_selectors } : undefined}
                          onResolvedCoordinates={(coords) => setAiCoordinates(coords)}
                        />
                      </div>
                  <div className="flex justify-end gap-3 mt-4">
                    <Button variant="outline" className="rounded-full" onClick={() => setStepWizardStep(1)}>Back</Button>
                    <Button className="bg-primary rounded-full" onClick={() => { const cfg = lastLocator || (lastSelector ? { selector_type: "css", primary_selector: lastSelector, fallback_selectors: [] } : undefined); const newStep = { id: tourSteps.length + 1, title: wizardTitle, description: wizardDesc, selector: lastSelector, targetUrl: wizardTargetUrl, displayType: wizardType, method: wizardMethod, cfg }; setTourSteps([...tourSteps, newStep]); setIsStepWizardOpen(false); setPinMode(false); }}>Save Step</Button>
                  </div>
                    </>
                  )}
                </div>
              </div>
            )}
            {!isStepWizardOpen && (
              <>
                <DndContext onDragEnd={onDragEnd}>
                  <SortableContext items={tourSteps.map(s => s.id)} strategy={verticalListSortingStrategy}>
                    {tourSteps.map((stepData) => (
                      <SortableItem key={stepData.id} stepData={stepData} />
                    ))}
                  </SortableContext>
                </DndContext>
                {isStepsMode && (
                  <Button variant="outline" className="w-full border-accent text-accent hover:bg-accent/10" onClick={() => { setIsStepWizardOpen(true); setStepWizardStep(1); setWizardTitle(""); setWizardDesc(""); setWizardType("tooltip"); setWizardTargetUrl(targetUrl || ""); setWizardMethod("ai"); }}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add Step
                  </Button>
                )}
                <div className="mt-4 p-4 rounded-lg bg-muted/30 border">
                  <div className="flex items-center justify-between">
                    <Label>Payload Preview</Label>
                    <Button variant="ghost" size="sm" onClick={() => {
                      const pid = selectedProductId || productId || "";
                      const preview = {
                        product_id: pid,
                        steps: tourSteps.map(s => ({
                          title: s.title,
                          description: s.description,
                          target_url: (s.targetUrl || targetUrl || "").replace(/`/g, "").trim(),
                          method: s.method || "ai",
                          display_type: s.displayType || "tooltip",
                          cfg: s.cfg || { selector_type: "css", primary_selector: s.selector || "", fallback_selectors: [] },
                        }))
                      };
                      navigator.clipboard.writeText(JSON.stringify(preview, null, 2));
                      toast({ title: "Copied JSON" });
                    }}>Copy JSON</Button>
                  </div>
                  <pre className="text-xs overflow-auto max-h-64 bg-background border mt-2 p-3 rounded">
{JSON.stringify({
  product_id: selectedProductId || productId || "",
  steps: tourSteps.map(s => ({
    title: s.title,
    description: s.description,
    target_url: (s.targetUrl || targetUrl || "").replace(/`/g, "").trim(),
    method: s.method || "ai",
    display_type: s.displayType || "tooltip",
    cfg: s.cfg || { selector_type: "css", primary_selector: s.selector || "", fallback_selectors: [] },
  }))
}, null, 2)}
                  </pre>
                </div>
                {tourSteps.length > 0 && (
                  <StepPreviewGrid
                    steps={tourSteps}
                    targetUrlFallback={targetUrl}
                    tourName={tourName}
                    tourGoal={tourGoal}
                    configMode={selectedMode}
                    configuredModes={configuredModes}
                    onReorder={(reordered) => setTourSteps(reordered)}
                    onUpdateStep={(id, partial) => {
                      setTourSteps(tourSteps.map(s => s.id === id ? { ...s, ...partial } : s));
                    }}
                    onEditStep={(id) => {
                      setEditingSteps({ ...editingSteps, [id]: true });
                    }}
                  />
                )}
              </>
            )}
            </CardContent>
          </Card>
      )}

      {/* Pathwise Copilot */}
      <PathwiseCopilot context={{ step, mode: selectedMode }} />
        </div>
      </div>

      
  <AlertDialog open={publishOpen} onOpenChange={setPublishOpen}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Publish draft?</AlertDialogTitle>
      </AlertDialogHeader>
      <p className="text-sm text-muted-foreground">Publishing will make this tour active for users.</p>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction onClick={() => { setVersion("active"); setPublishOpen(false); toast({ title: "Draft published" }); }}>Publish</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>

  <DownloadGuideDialog 
    open={downloadDialogOpen} 
    onOpenChange={setDownloadDialogOpen} 
    onDownload={handleDownloadFormat}
    isDownloading={isExporting}
  />
    </div>
  );
}
