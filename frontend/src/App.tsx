import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import Calibration from "./pages/Calibration";
import Session from "./pages/Session";
import TestSession from "./pages/TestSession";
import TestPage from "./pages/TestPage";
import NotFound from "./pages/NotFound";
import { ParentSetup } from "./components/parent/ParentSetup";
import ImageSession from "./pages/ImageSession";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          {/* Open directly to Parent Setup (main menu) as per spec */}
          <Route
            path="/"
            element={
              <ParentSetup
                onSessionStart={(config) => {
                  try {
                    sessionStorage.setItem('session-config', JSON.stringify(config));
                  } catch {}
                  window.location.href = `/session`;
                }}
              />
            }
          />
          <Route path="/setup" element={
            <ParentSetup
              onSessionStart={(config) => {
                try {
                  sessionStorage.setItem('session-config', JSON.stringify(config));
                } catch {}
                window.location.href = `/session`;
              }}
            />
          } />
          {/* Keep landing available for later */}
          <Route path="/landing" element={<Index />} />
          <Route path="/test-page" element={<TestPage />} />
          <Route path="/calibration" element={<Calibration />} />
          <Route path="/session" element={<ImageSession />} />
          <Route path="/test" element={<TestSession />} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
