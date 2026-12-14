import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { Layout } from "./components/Layout/Layout";
import Dashboard from "./pages/Dashboard";
import Sessions from "./pages/observe/Sessions";
import SessionReplay from "./pages/observe/SessionReplay";
import SessionRecorderDemo from "./pages/observe/SessionRecorderDemo";
import Tours from "./pages/guide/Tours";
import TourBuilder from "./pages/guide/TourBuilder";
import PathBuilder from "./pages/guide/PathBuilder";
import GuideView from "./pages/guide/GuideView";
import { OnScreenGuideBuilderList } from "./pages/guide/OnScreenGuideBuilderList";
import { AIDocsGuide } from "./pages/guide/AIDocsGuide";
import Login from "./pages/auth/Login";
import Signup from "./pages/auth/Signup";
import CustomerOnboarding from "./pages/onboarding/CustomerOnboarding";
import NotFound from "./pages/NotFound";
import ProductsList from "./modules/products/pages/ProductsList";
import ProductDetail from "./modules/products/pages/ProductDetail";
import CreateProduct from "./modules/products/pages/CreateProduct";
import PathSmartDocBase from "./modules/knowledge-hub/pages/PathSmartDocBase";
import SettingsPage from "./modules/settings/pages/SettingsPage";
import { SessionReview } from "./onscreenguide";
import { SessionReplayProvider } from "./lib/session-replay/react";
import { FullPageLoader } from "./components/common/Loader";
import { AssetManagementPage } from "./modules/asset-management/pages/AssetManagementPage";

const queryClient = new QueryClient();

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return <FullPageLoader text="Loading..." />;
  }

  if (!user) {
    return <Navigate to="/auth/login" replace />;
  }

  return <>{children}</>;
};

const App = () => (
  <SessionReplayProvider config={{
    apiKey: 'demo-global-key',
    appId: 'pathsmart-admin',
    recordingDurationMs: 30000,
    environment: 'development'
  }}>
    <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter basename="/pathsmart-admin">
          <Routes>
            <Route path="/auth/login" element={<Login />} />
            <Route path="/auth/signup" element={<Signup />} />
            <Route
              path="/onboarding"
              element={
                <ProtectedRoute>
                  <CustomerOnboarding />
                </ProtectedRoute>
              }
            />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/observe"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/observe/sessions"
              element={
                <ProtectedRoute>
                  <Layout><Sessions /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/observe/replays/:id"
              element={
                <ProtectedRoute>
                  <Layout><SessionReplay /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/observe/recorder-demo"
              element={
                <ProtectedRoute>
                  <Layout><SessionRecorderDemo /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/observe/heatmaps"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/observe/funnels"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide"
              element={
                <ProtectedRoute>
                  <Layout><Tours /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/products"
              element={
                <ProtectedRoute>
                  <Layout><ProductsList /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/knowledge-hub"
              element={
                <ProtectedRoute>
                  <PathSmartDocBase />
                </ProtectedRoute>
              }
            />
            <Route
              path="/assets"
              element={
                <ProtectedRoute>
                  <AssetManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/products/new"
              element={
                <ProtectedRoute>
                  <Layout><CreateProduct /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/products/:productId"
              element={
                <ProtectedRoute>
                  <Layout><ProductDetail /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/product/:productId/knowledge-hub/*"
              element={<Navigate to="/guide/knowledge-hub" replace />}
            />
            <Route
              path="/guide/products/:productId/tours/new"
              element={
                <ProtectedRoute>
                  <Layout><TourBuilder /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/onscreen-builder"
              element={
                <ProtectedRoute>
                  <Layout><OnScreenGuideBuilderList /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/ai-docs"
              element={
                <ProtectedRoute>
                  <Layout><AIDocsGuide /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/tours"
              element={
                <ProtectedRoute>
                  <Layout><Tours /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/view"
              element={
                <ProtectedRoute>
                  <Layout><GuideView /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/view/:guideId"
              element={
                <ProtectedRoute>
                  <Layout><GuideView /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/tours/new"
              element={
                <ProtectedRoute>
                  <Layout><TourBuilder /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/tours/:id/edit"
              element={
                <ProtectedRoute>
                  <Layout><TourBuilder /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/tours/:id/steps/new"
              element={
                <ProtectedRoute>
                  <Layout><TourBuilder /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/tours/path-builder"
              element={
                <ProtectedRoute>
                  <PathBuilder />
                </ProtectedRoute>
              }
            />
            <Route
              path="/on-screen/session/:sessionId/review"
              element={
                <ProtectedRoute>
                  <Layout><SessionReview /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/onscreen-builder"
              element={
                <ProtectedRoute>
                  <Layout><OnScreenGuideBuilderList /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/templates"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/experiments"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/guide/targeting"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/analyse"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/analyse/dashboards"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/analyse/reports"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/analyse/retention"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/team"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/billing"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/api-keys"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/compliance"
              element={
                <ProtectedRoute>
                  <Layout><Dashboard /></Layout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <Layout><SettingsPage /></Layout>
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
            </BrowserRouter>
          </TooltipProvider>
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  </SessionReplayProvider>
);

export default App;
