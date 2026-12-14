import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Users, Video, AlertTriangle, CheckCircle, Plus, Eye, Play } from "lucide-react";
import { useNavigate } from "react-router-dom";
import TourDemo from "@/components/TourDemo";

const stats = [
  { label: "Daily Active Users", value: "2,847", icon: Users, change: "+12.5%" },
  { label: "Total Sessions", value: "18,392", icon: Video, change: "+8.2%" },
  { label: "Error Events", value: "127", icon: AlertTriangle, change: "-3.1%" },
  { label: "Tour Completions", value: "1,234", icon: CheckCircle, change: "+18.7%" },
];

const recentTours = [
  { name: "Onboarding Flow", status: "Active", completion: "78%", views: 234 },
  { name: "Feature Discovery", status: "Active", completion: "65%", views: 189 },
  { name: "Settings Guide", status: "Draft", completion: "N/A", views: 0 },
];

export default function Dashboard() {
  const navigate = useNavigate();
  const [showTourDemo, setShowTourDemo] = useState(false);

  return (
    <div className="space-y-6 animate-fade-in">
      {showTourDemo && <TourDemo />}
      
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">360 View</h1>
          <p className="text-muted-foreground mt-1">
            Welcome back! Here's what's happening with your product.
          </p>
        </div>
        <div className="flex gap-3">
          <Button onClick={() => setShowTourDemo(true)} variant="outline" className="border-accent text-accent hover:bg-accent/10">
            <Play className="mr-2 h-4 w-4" />
            Demo Tour
          </Button>
          <Button onClick={() => navigate("/observe/sessions")} variant="outline" className="border-accent text-accent hover:bg-accent/10">
            <Eye className="mr-2 h-4 w-4" />
            View Sessions
          </Button>
          <Button onClick={() => navigate("/guide/tours/new")} className="bg-primary hover:bg-primary/90 create-tour-btn">
            <Plus className="mr-2 h-4 w-4" />
            Create Tour
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="stat-card hover:border-primary/50 transition-colors">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {stat.label}
                </CardTitle>
                <Icon className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stat.value}</div>
                <p className="text-xs text-success mt-1">{stat.change} from last week</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="recent-tours-card">
        <CardHeader>
          <CardTitle>Recent Tours</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {recentTours.map((tour) => (
              <div
                key={tour.name}
                className="flex items-center justify-between p-4 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-pointer"
                onClick={() => navigate("/guide/tours")}
              >
                <div>
                  <div className="font-medium">{tour.name}</div>
                  <div className="text-sm text-muted-foreground">
                    {tour.status} • {tour.views} views
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-medium">{tour.completion}</div>
                  <div className="text-xs text-muted-foreground">Completion</div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
