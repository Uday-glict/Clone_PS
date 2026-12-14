import { getIntegrationStatus, refreshIntegrationToken, generateGuideExport } from "@/lib/api";

export type DownloadFormat = 'pdf' | 'docs365' | 'docs360' | 'html' | 'docs';

interface DownloadGuideOptions {
  guideId: string;
  userId: string;
  type: 'MANUAL-GUIDE' | 'ONSCREEN-GUIDE';
  format: DownloadFormat;
  filenamePrefix?: string;
  toast: (options: { title: string; description?: string; variant?: "default" | "destructive" }) => void;
  onStart?: () => void;
  onComplete?: () => void;
  onSuccess?: (url: string) => void;
}

export const downloadGuide = async ({
  guideId,
  userId,
  type,
  format,
  filenamePrefix = "guide",
  toast,
  onStart,
  onComplete,
  onSuccess
}: DownloadGuideOptions) => {
  if (!guideId) return;

  if (format === 'docs365') {
      try {
          const res = await getIntegrationStatus(userId);
          const statusValue = res.data?.value;
          
          if (statusValue === 1) {
              toast({ title: "Account Linked", description: "Generating Docs365 export..." });
          } else if (statusValue === -1) {
               const email = localStorage.getItem("auth_email");
               if (!email) {
                  toast({ title: "Session Expired", description: "Please login again.", variant: "destructive" });
                  return;
               }

               toast({ title: "Session Expired", description: "Refreshing token..." });
               try {
                   await refreshIntegrationToken(userId, email);
                   // If refresh is successful, proceed with export
                   toast({ title: "Token Refreshed", description: "Retrying export..." });
               } catch (refreshErr) {
                   toast({ title: "Refresh Failed", description: "Please reconnect your Docs365 account in Settings.", variant: "destructive" });
                   return;
               }
          } else {
               toast({ title: "Not Connected", description: "Please connect your Docs365 account in Settings first.", variant: "destructive" });
               return;
          }
      } catch (e) {
           toast({ title: "Error", description: "Could not check Docs365 status", variant: "destructive" });
           return;
      }
  }

  // Map formats to API expected format
  let apiFormat: 'pdf' | 'docx' | 'html' | 'docs365' | 'docs360' = 'pdf';
  if (format === 'html') apiFormat = 'html';
  if (format === 'docs360') apiFormat = 'docs360';
  if (format === 'docs') apiFormat = 'docs360';
  if (format === 'docs365') apiFormat = 'docs365';

  if (format !== "html" && onStart) onStart();

  try {
      let htmlLoaderEl: HTMLDivElement | null = null;
      if (format === "html") {
        const wrapper = document.createElement("div");
        wrapper.style.position = "fixed";
        wrapper.style.inset = "0";
        wrapper.style.background = "rgba(17, 24, 39, 0.45)";
        wrapper.style.backdropFilter = "blur(2px)";
        wrapper.style.display = "flex";
        wrapper.style.alignItems = "center";
        wrapper.style.justifyContent = "center";
        wrapper.style.zIndex = "99999";
        wrapper.innerHTML = `
          <style>
            .ps-loader-card { width: 360px; max-width: 92vw; background: #0B1220; color: #E5E7EB; border: 1px solid #1F2937; border-radius: 14px; box-shadow: 0 10px 24px rgba(0,0,0,0.35); padding: 20px 22px; font: 14px/20px system-ui, -apple-system, Segoe UI, Roboto, Ubuntu, Cantarell, Noto Sans, sans-serif; }
            .ps-loader-header { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
            .ps-spinner { width: 22px; height: 22px; border: 3px solid rgba(59,130,246,0.25); border-top-color: #3B82F6; border-radius: 50%; animation: ps-spin 1s linear infinite; }
            @keyframes ps-spin { to { transform: rotate(360deg); } }
            .ps-title { font-weight: 600; letter-spacing: .2px; }
            .ps-sub { font-size: 12px; color: #9CA3AF; margin-top: -2px; }
            .ps-bar { position: relative; height: 8px; border-radius: 9999px; background: #111827; border: 1px solid #1F2937; overflow: hidden; margin-top: 14px; }
            .ps-bar::before { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, rgba(59,130,246,0.1) 0%, rgba(59,130,246,0.35) 50%, rgba(59,130,246,0.1) 100%); transform: translateX(-100%); animation: ps-slide 1.4s ease-in-out infinite; }
            @keyframes ps-slide { 0% { transform: translateX(-100%); } 50% { transform: translateX(-20%); } 100% { transform: translateX(100%); } }
            .ps-dots { display: inline-flex; gap: 6px; margin-top: 10px; }
            .ps-dot { width: 6px; height: 6px; border-radius: 50%; background: #3B82F6; opacity: 0.35; animation: ps-pulse 1.2s ease-in-out infinite; }
            .ps-dot:nth-child(2) { animation-delay: .2s; }
            .ps-dot:nth-child(3) { animation-delay: .4s; }
            @keyframes ps-pulse { 0%, 100% { transform: translateY(0); opacity: .35; } 50% { transform: translateY(-2px); opacity: 1; } }
          </style>
          <div class="ps-loader-card" role="status" aria-live="polite">
            <div class="ps-loader-header">
              <div class="ps-spinner" aria-hidden="true"></div>
              <div>
                <div class="ps-title">Preparing HTML Viewer</div>
                <div class="ps-sub">Generating step images and layout</div>
              </div>
            </div>
            <div class="ps-bar"></div>
            <div class="ps-dots" aria-hidden="true">
              <div class="ps-dot"></div>
              <div class="ps-dot"></div>
              <div class="ps-dot"></div>
            </div>
          </div>
        `;
        document.body.appendChild(wrapper);
        htmlLoaderEl = wrapper;
      }
      if (format !== "html") {
        toast({ title: `Generating ${format.toUpperCase()}...` });
      }
      
      const res = await generateGuideExport(guideId, userId, type, apiFormat);
      
      const data = res.data;
      const responseData = data.data || data;

      if (format === "html") {
          const payloadJson = JSON.stringify(responseData);
          sessionStorage.setItem("docs360Data", payloadJson);
          const viewerId =
            (typeof responseData?.tourId === "string" && responseData.tourId) ||
            (typeof responseData?.exportId === "string" && responseData.exportId) ||
            guideId;

          const firstSeg = window.location.pathname.split("/").filter(Boolean)[0] || "";
          const knownRoots: Record<string, true> = {
              guide: true,
              observe: true,
              auth: true,
              onboarding: true,
              settings: true,
              admin: true,
              analyse: true,
            };
          const base = firstSeg && !knownRoots[firstSeg] ? `/${firstSeg}` : "";
          const w = window.open(`${base}/guide/view/${viewerId}`, "_blank");
          try {
              w?.sessionStorage?.setItem("docs360Data", payloadJson);
          } catch {
          }
          if (htmlLoaderEl && htmlLoaderEl.parentNode) {
            htmlLoaderEl.parentNode.removeChild(htmlLoaderEl);
          }
          return;
      }
      
      const downloadUrl =
        responseData.pdfPath ||
        responseData.url ||
        responseData.path ||
        responseData.docxPath ||
        responseData.docs360Path ||
        responseData.docsPath ||
        responseData.htmlPath;
      
      if (downloadUrl) {
          const finalUrl = downloadUrl.replace(/`/g, "").trim();
          
          if (onSuccess) {
            if (apiFormat === "docs360") window.open(finalUrl, "_blank");
            onSuccess(finalUrl);
            return;
          }

          // Fallback if no onSuccess provided (though consumers should provide it now)
          window.open(finalUrl, '_blank');
      } else {
          if (apiFormat === 'docs365' && data.success) {
               toast({ title: "Export Successful", description: "Guide exported to Docs365." });
          } else {
               console.error("Export response:", data);
               toast({ title: "Export failed", description: "Download URL not found in response", variant: "destructive" });
          }
      }
  } catch (err) {
      console.error(err);
      toast({ title: "Export failed", description: `Could not generate ${format.toUpperCase()}`, variant: "destructive" });
  } finally {
      try {
        // Ensure HTML loader is removed even on error
        // htmlLoaderEl is scoped to the try-catch; redeclare reference safely
        const overlays = document.querySelectorAll('div[style*="z-index: 99999"]');
        overlays.forEach((n) => {
          if (format === "html" && n && (n as HTMLElement).innerHTML.includes("Preparing HTML Viewer")) {
            n.parentNode?.removeChild(n);
          }
        });
      } catch {}
      if (onComplete && format !== "html") onComplete();
  }
};
