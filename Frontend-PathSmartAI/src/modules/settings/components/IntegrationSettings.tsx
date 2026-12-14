import React, { useState, useEffect } from 'react';
import { 
  Card, 
  CardHeader, 
  CardTitle, 
  CardDescription, 
  CardContent, 
  CardFooter 
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Tooltip, 
  TooltipContent, 
  TooltipProvider, 
  TooltipTrigger 
} from "@/components/ui/tooltip";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { 
  HelpCircle, 
  CheckCircle, 
  XCircle, 
  RefreshCw, 
  FileText, 
  Link as LinkIcon, 
  Unlink,
  ExternalLink,
  ShieldCheck,
  Zap
} from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/hooks/use-toast";
import { Spinner } from "@/components/common/Loader";
import { API_BASE_URL } from "@/config/env";

export const IntegrationSettings = () => {
  // State for connection status
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  
  // State for feedback
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info', message: string } | null>(null);

  // Check Connection Status on Mount
  useEffect(() => {
    const checkStatus = async () => {
      try {
        const userId = localStorage.getItem('auth_user_id');
        if (!userId) return;

        const response = await fetch(`${API_BASE_URL}/status/${userId}`);
        if (response.ok) {
          const data = await response.json();
          // Handle status values: 1 = Connected, 0 = Not Connected, -1 = Expired/Disconnected
          if (data.value === 1) {
            setIsConnected(true);
          } else if (data.value === -1) {
            setIsConnected(false);
            setFeedback({
              type: 'error',
              message: 'Docs365 session expired. Please reconnect.'
            });
          } else {
            setIsConnected(false);
          }
        }
      } catch (error) {
        console.error("Failed to check Docs365 status:", error);
      }
    };

    checkStatus();
  }, []);

  // Connection Handler
  const handleConnect = async () => {
    setIsConnecting(true);
    setFeedback(null);

    try {
      // 1. Get User Details from LocalStorage
      const userId = localStorage.getItem('auth_user_id');
      const email = localStorage.getItem('auth_email');

      if (!userId || !email) {
        throw new Error("User details not found. Please log in again.");
      }

      // 2. Prepare Payload
      const payload = {
        userId: userId,
        email: email
      };

      // 3. Call the API
      const loginUrl = `${API_BASE_URL}/login`;
      try {
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = loginUrl;
        const u = document.createElement('input');
        u.type = 'hidden';
        u.name = 'userId';
        u.value = userId;
        const e = document.createElement('input');
        e.type = 'hidden';
        e.name = 'email';
        e.value = email;
        form.appendChild(u);
        form.appendChild(e);
        document.body.appendChild(form);
        form.submit();
        return;
      } catch {
        const qs = new URLSearchParams({ userId, email }).toString();
        window.location.href = `${loginUrl}?${qs}`;
        return;
      }

    } catch (error: any) {
      console.error("Integration Error:", error);
      setFeedback({
        type: 'error',
        message: error.message || 'Failed to connect to Docs365.'
      });
      toast({
        variant: "destructive",
        title: "Integration Failed",
        description: error.message || "Could not connect to Docs365.",
      });
    } finally {
      setIsConnecting(false);
    }
  };

  // Mock disconnect handler
  const handleDisconnect = () => {
    setIsConnecting(true);
    setFeedback(null);
    
    setTimeout(() => {
      setIsConnecting(false);
      setIsConnected(false);
      setFeedback({
        type: 'info',
        message: 'Docs365 account disconnected.'
      });
      toast({
        title: "Disconnected",
        description: "Docs365 account disconnected.",
      });
    }, 1000);
  };

  // Mock sync handler
  const handleSync = () => {
    setIsSyncing(true);
    setFeedback(null);
    
    setTimeout(() => {
      setIsSyncing(false);
      setFeedback({
        type: 'success',
        message: 'Documents synced successfully.'
      });
      toast({
        title: "Sync Complete",
        description: "Your documents are up to date.",
      });
    }, 2500);
  };

  // Mock fetch handler
  const handleFetch = () => {
    setIsFetching(true);
    setFeedback(null);
    
    setTimeout(() => {
      setIsFetching(false);
      setFeedback({
        type: 'success',
        message: 'Latest changes fetched from Docs365.'
      });
      toast({
        title: "Fetch Complete",
        description: "Latest changes have been retrieved.",
      });
    }, 1500);
  };

  return (
    <div className="space-y-8 animate-fade-in max-w-5xl mx-auto">
      {/* 1. Enhanced Header Section */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 p-8 text-white shadow-xl">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <h2 className="text-3xl font-bold tracking-tight">Docs365 Integration</h2>
              <Badge variant="secondary" className="bg-white/20 text-white hover:bg-white/30 border-none backdrop-blur-sm">
                Beta
              </Badge>
            </div>
            <p className="text-blue-100 max-w-xl text-lg">
              Supercharge your workflow by connecting your Microsoft Docs365 account. 
              Sync documents, automate updates, and keep your knowledge base synchronized in real-time.
            </p>
          </div>
          <div className="flex items-center gap-4">
             <div className="p-4 bg-white/10 rounded-xl backdrop-blur-md border border-white/20 shadow-inner">
                <ShieldCheck className="w-8 h-8 text-blue-200" />
             </div>
             <div className="p-4 bg-white/10 rounded-xl backdrop-blur-md border border-white/20 shadow-inner">
                <Zap className="w-8 h-8 text-yellow-300" />
             </div>
          </div>
        </div>
        
        {/* Decorative Background Elements */}
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-64 h-64 bg-white/5 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 left-0 -mb-10 -ml-10 w-64 h-64 bg-blue-500/20 rounded-full blur-3xl pointer-events-none"></div>
      </div>

      {/* 2. Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Column: Status & Connection */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-t-4 border-t-primary shadow-sm hover:shadow-md transition-shadow">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                   <CardTitle className="text-xl flex items-center gap-2">
                     Connection Status
                   </CardTitle>
                   <CardDescription className="mt-1">
                     Manage your active session with Docs365.
                   </CardDescription>
                </div>
                {isConnected ? (
                  <Badge variant="default" className="bg-green-100 text-green-700 hover:bg-green-200 px-3 py-1 text-sm border-green-200">
                    <CheckCircle className="w-3.5 h-3.5 mr-1.5" />
                    Connected
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="bg-slate-100 text-slate-600 px-3 py-1 text-sm">
                    <XCircle className="w-3.5 h-3.5 mr-1.5" />
                    Not Connected
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              
              {/* Feedback Alert */}
              {feedback && (
                <Alert variant={feedback.type === 'error' ? "destructive" : "default"} className={`
                  ${feedback.type === 'success' ? 'border-green-200 bg-green-50 text-green-800' : ''}
                  ${feedback.type === 'info' ? 'border-blue-200 bg-blue-50 text-blue-800' : ''}
                  animate-in fade-in slide-in-from-top-2
                `}>
                  {feedback.type === 'success' && <CheckCircle className="h-4 w-4 stroke-current" />}
                  {feedback.type === 'error' && <XCircle className="h-4 w-4 stroke-current" />}
                  {feedback.type === 'info' && <HelpCircle className="h-4 w-4 stroke-current" />}
                  <AlertTitle className="capitalize font-semibold">{feedback.type}</AlertTitle>
                  <AlertDescription>
                    {feedback.message}
                  </AlertDescription>
                </Alert>
              )}

              {/* Action Area */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-6 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                <div className="flex items-center gap-4">
                  <div className={`p-3 rounded-full ${isConnected ? 'bg-green-100' : 'bg-blue-100'}`}>
                    <FileText className={`h-6 w-6 ${isConnected ? 'text-green-600' : 'text-blue-600'}`} />
                  </div>
                  <div>
                    <h4 className="font-semibold text-foreground">Microsoft Docs365</h4>
                    <p className="text-sm text-muted-foreground">
                      {isConnected ? "Account linked and ready to sync." : "Link your account to enable features."}
                    </p>
                  </div>
                </div>
                
                {isConnected ? (
                  <Button 
                    variant="destructive" 
                    onClick={handleDisconnect}
                    disabled={isConnecting || isSyncing || isFetching}
                    className="w-full sm:w-auto min-w-[140px]"
                  >
                    {isConnecting ? (
                      <Spinner size="sm" className="mr-2" />
                    ) : (
                      <Unlink className="mr-2 h-4 w-4" />
                    )}
                    Disconnect
                  </Button>
                ) : (
                  <Button 
                    onClick={handleConnect}
                    disabled={isConnecting}
                    className="w-full sm:w-auto min-w-[140px] bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-600/20 transition-all hover:scale-[1.02]"
                  >
                    {isConnecting ? (
                      <Spinner size="sm" className="mr-2" />
                    ) : (
                      <div className="flex items-center">
                        <LinkIcon className="mr-2 h-4 w-4" />
                        <span>Connect Account</span>
                      </div>
                    )}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Conditional Actions */}
          {isConnected && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in slide-in-from-bottom-4 duration-500 fade-in">
              <Card className="hover:border-primary/50 transition-colors cursor-pointer group">
                <CardHeader>
                  <CardTitle className="text-lg group-hover:text-primary transition-colors">Sync Documents</CardTitle>
                  <CardDescription>
                    Manually trigger a full synchronization.
                  </CardDescription>
                </CardHeader>
                <CardFooter>
                  <Button 
                    onClick={handleSync} 
                    disabled={isSyncing || isFetching}
                    className="w-full"
                    variant="secondary"
                  >
                    {isSyncing ? (
                      <>
                        <Spinner size="sm" className="mr-2" />
                        Syncing...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="mr-2 h-4 w-4" />
                        Sync Now
                      </>
                    )}
                  </Button>
                </CardFooter>
              </Card>

              <Card className="hover:border-primary/50 transition-colors cursor-pointer group">
                <CardHeader>
                  <CardTitle className="text-lg group-hover:text-primary transition-colors">Fetch Latest</CardTitle>
                  <CardDescription>
                    Check for recent modifications only.
                  </CardDescription>
                </CardHeader>
                <CardFooter>
                  <Button 
                    variant="outline" 
                    onClick={handleFetch} 
                    disabled={isSyncing || isFetching}
                    className="w-full"
                  >
                    {isFetching ? (
                      <>
                        <Spinner size="sm" className="mr-2" />
                        Fetching...
                      </>
                    ) : (
                      <>
                        <FileText className="mr-2 h-4 w-4" />
                        Fetch Changes
                      </>
                    )}
                  </Button>
                </CardFooter>
              </Card>
            </div>
          )}
        </div>

        {/* Right Column: Info & Help */}
        <div className="space-y-6">
          <Card className="bg-gradient-to-b from-slate-50 to-white">
            <CardHeader>
              <CardTitle className="text-lg">Integration Features</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-4">
                <li className="flex gap-3">
                  <div className="mt-1 bg-blue-100 p-1 rounded-full h-fit">
                    <CheckCircle className="h-4 w-4 text-blue-600" />
                  </div>
                  <div>
                    <span className="font-medium text-sm block">Real-time Sync</span>
                    <span className="text-xs text-muted-foreground">Keep documents up to date automatically.</span>
                  </div>
                </li>
                <li className="flex gap-3">
                  <div className="mt-1 bg-blue-100 p-1 rounded-full h-fit">
                    <CheckCircle className="h-4 w-4 text-blue-600" />
                  </div>
                  <div>
                    <span className="font-medium text-sm block">Secure Access</span>
                    <span className="text-xs text-muted-foreground">Enterprise-grade security for your data.</span>
                  </div>
                </li>
                <li className="flex gap-3">
                  <div className="mt-1 bg-blue-100 p-1 rounded-full h-fit">
                    <CheckCircle className="h-4 w-4 text-blue-600" />
                  </div>
                  <div>
                    <span className="font-medium text-sm block">Smart Indexing</span>
                    <span className="text-xs text-muted-foreground">AI-powered search and organization.</span>
                  </div>
                </li>
              </ul>
            </CardContent>
            <CardFooter>
               <Button variant="link" className="w-full text-muted-foreground hover:text-primary">
                 <ExternalLink className="w-4 h-4 mr-2" />
                 View Documentation
               </Button>
            </CardFooter>
          </Card>
        </div>

      </div>
    </div>
  );
};
