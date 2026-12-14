import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { 
  Search, 
  Bell, 
  Settings, 
  User, 
  Home,
  FileText,
  BarChart
} from "lucide-react";

export const TourPreviewUI = () => {
  return (
    <div className="relative w-full h-full bg-background rounded-lg border border-border overflow-hidden">
      {/* Mock App Header */}
      <div className="border-b border-border bg-card p-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="h-8 w-32 bg-muted rounded" />
          <div className="hidden sm:flex items-center gap-2">
            <Button variant="ghost" size="sm"><Home className="h-4 w-4" /></Button>
            <Button variant="ghost" size="sm"><FileText className="h-4 w-4" /></Button>
            <Button variant="ghost" size="sm"><BarChart className="h-4 w-4" /></Button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="relative">
            <Search className="h-4 w-4" />
            {/* Tour Step 1 */}
            <div className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold animate-pulse">
              1
            </div>
          </Button>
          <Button variant="ghost" size="icon">
            <Bell className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon">
            <Settings className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon">
            <User className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Mock Content Area */}
      <div className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="h-8 w-48 bg-muted rounded mb-2" />
            <div className="h-4 w-64 bg-muted/50 rounded" />
          </div>
          <div className="relative">
            <Button className="bg-primary hover:bg-primary/90">
              Create New
            </Button>
            {/* Tour Step 2 */}
            <div className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold animate-pulse" style={{ animationDelay: '0.2s' }}>
              2
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="p-4 space-y-2 relative">
            <div className="h-4 w-20 bg-muted rounded" />
            <div className="h-8 w-full bg-muted/50 rounded" />
            <div className="h-3 w-32 bg-muted/30 rounded" />
            {/* Tour Step 3 */}
            <div className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold animate-pulse" style={{ animationDelay: '0.4s' }}>
              3
            </div>
          </Card>
          
          <Card className="p-4 space-y-2">
            <div className="h-4 w-20 bg-muted rounded" />
            <div className="h-8 w-full bg-muted/50 rounded" />
            <div className="h-3 w-32 bg-muted/30 rounded" />
          </Card>
          
          <Card className="p-4 space-y-2">
            <div className="h-4 w-20 bg-muted rounded" />
            <div className="h-8 w-full bg-muted/50 rounded" />
            <div className="h-3 w-32 bg-muted/30 rounded" />
          </Card>
        </div>

        <Card className="p-4">
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3 p-3 rounded bg-muted/30">
                <div className="h-10 w-10 rounded-full bg-muted" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-3/4 bg-muted rounded" />
                  <div className="h-2 w-1/2 bg-muted/50 rounded" />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Tour Tooltip Example */}
      <div className="absolute top-20 right-8 w-64 bg-popover border border-border rounded-lg shadow-lg p-4 space-y-3 animate-scale-in">
        <div className="flex items-center justify-between">
          <Badge variant="secondary">Step 1 of 3</Badge>
          <span className="text-xs text-muted-foreground">1/3</span>
        </div>
        <div>
          <h4 className="font-semibold text-foreground mb-1">Search Functionality</h4>
          <p className="text-sm text-muted-foreground">
            Use this search bar to quickly find items across your workspace
          </p>
        </div>
        <div className="flex justify-between items-center pt-2 border-t border-border">
          <Button variant="ghost" size="sm">Skip</Button>
          <Button size="sm" className="bg-primary hover:bg-primary/90">
            Next
          </Button>
        </div>
      </div>
    </div>
  );
};
