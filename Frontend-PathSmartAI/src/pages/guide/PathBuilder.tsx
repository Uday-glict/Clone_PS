import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ArrowLeft,
  Plus,
  Save,
  Sparkles,
  MousePointerClick,
  Code,
  Eye,
  CheckCircle,
  GripVertical,
  Trash2,
  Link as LinkIcon,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

const pages = [
  { url: "https://app.example.com/dashboard", steps: 2 },
  { url: "https://app.example.com/settings", steps: 1 },
];

const steps = [
  { id: 1, page: 0, title: "Dashboard Welcome", element: ".welcome-banner" },
  { id: 2, page: 0, title: "Create Project", element: ".create-btn" },
  { id: 3, page: 1, title: "Open Settings", element: ".settings-link" },
];

export default function PathBuilder() {
  const navigate = useNavigate();
  const [currentPage, setCurrentPage] = useState(0);
  const [mode, setMode] = useState<"ai" | "click" | "manual">("ai");

  return (
    <div className="min-h-screen bg-background dark">
      <div className="border-b border-border bg-card">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="icon" onClick={() => navigate("/guide/tours/new")}>
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <div>
                <h1 className="text-xl font-bold text-foreground">AI Path Builder</h1>
                <p className="text-sm text-muted-foreground">Multi-page tour workspace</p>
              </div>
            </div>
            <div className="flex gap-3">
              <Button variant="outline" className="border-accent text-accent hover:bg-accent/10">
                <CheckCircle className="mr-2 h-4 w-4" />
                Validate Anchors
              </Button>
              <Button className="bg-primary hover:bg-primary/90">
                <Save className="mr-2 h-4 w-4" />
                Save & Return
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-6">
        <div className="grid grid-cols-3 gap-6">
          <Card className="col-span-2">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Page Preview</CardTitle>
                <div className="flex items-center gap-2">
                  <select
                    value={currentPage}
                    onChange={(e) => setCurrentPage(Number(e.target.value))}
                    className="px-3 py-2 rounded-lg bg-muted text-sm"
                  >
                    {pages.map((page, i) => (
                      <option key={i} value={i}>
                        Page {i + 1}: {page.url}
                      </option>
                    ))}
                  </select>
                  <Button variant="outline" size="sm" className="border-accent text-accent hover:bg-accent/10">
                    <Plus className="mr-2 h-4 w-4" />
                    Add Page
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="aspect-video bg-muted rounded-lg flex items-center justify-center mb-4">
                <div className="text-center">
                  <Eye className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground">
                    Live preview of {pages[currentPage].url}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Click elements to place anchors
                  </p>
                </div>
              </div>

              <Tabs value={mode} onValueChange={(v) => setMode(v as any)}>
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="ai">
                    <Sparkles className="mr-2 h-4 w-4" />
                    AI Mode
                  </TabsTrigger>
                  <TabsTrigger value="click">
                    <MousePointerClick className="mr-2 h-4 w-4" />
                    Click Mode
                  </TabsTrigger>
                  <TabsTrigger value="manual">
                    <Code className="mr-2 h-4 w-4" />
                    Manual
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="ai" className="space-y-3 mt-4">
                  <Input placeholder="Describe the element to locate..." />
                  <Button className="w-full bg-primary hover:bg-primary/90">
                    <Sparkles className="mr-2 h-4 w-4" />
                    AI Locate Element
                  </Button>
                </TabsContent>

                <TabsContent value="click" className="mt-4">
                  <div className="p-4 border border-dashed border-primary rounded-lg text-center">
                    <p className="text-sm text-muted-foreground">
                      Click elements in the preview to add them as steps
                    </p>
                  </div>
                </TabsContent>

                <TabsContent value="manual" className="space-y-3 mt-4">
                  <Input placeholder="CSS selector or XPath" />
                  <Button variant="outline" className="w-full border-accent text-accent hover:bg-accent/10">
                    Validate Selector
                  </Button>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Path Steps</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {steps.map((step, i) => (
                  <div key={step.id}>
                    <div className="p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-move">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <GripVertical className="h-4 w-4 text-muted-foreground" />
                          <Badge variant="outline">Step {i + 1}</Badge>
                          <Badge variant="secondary" className="text-xs">
                            Page {step.page + 1}
                          </Badge>
                        </div>
                        <Button variant="ghost" size="icon" className="h-6 w-6">
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                      <div className="text-sm font-medium">{step.title}</div>
                      <div className="text-xs text-muted-foreground font-mono mt-1">
                        {step.element}
                      </div>
                    </div>
                    {i < steps.length - 1 && step.page !== steps[i + 1].page && (
                      <div className="flex items-center justify-center py-2">
                        <LinkIcon className="h-4 w-4 text-primary" />
                        <span className="text-xs text-muted-foreground ml-2">
                          Page transition
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <Button variant="outline" className="w-full mt-4 border-accent text-accent hover:bg-accent/10">
                <Plus className="mr-2 h-4 w-4" />
                Add Step
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
