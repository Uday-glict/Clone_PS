import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { 
  Eye, Save, Upload, FileText, MoreHorizontal, 
  Trash2, History, Share2, Info, X, ChevronDown, Check,
  Target, Zap, Lock, Unlock, Copy, Plus, FileCode, Variable, 
  Image as ImageIcon, FileArchive, Clock, RotateCcw, Loader2, AlignLeft, BookOpen, AlertTriangle, RefreshCw, Download
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { TiptapEditor } from "./TiptapEditor";
import type { PublishedSharedRef } from "./SharedRefMenu";
import { GlossaryHover } from "./GlossaryHover";
import { sharedComponentsService, getSharedContextIds } from "../../shared-components/services/sharedComponentsService";
import { debounce } from "../../utils/debounce";
import { transformBlocksToHtml, renderArticleHtml } from "../../utils/contentRender";
import { downloadArticleExport, type ExportFormat } from "../../utils/exportActions";
import type { DocArticle, DocStatus, DocVersion } from "../../types/manage-docs.types";
import { Breadcrumbs, type BreadcrumbItem } from "../Breadcrumbs/Breadcrumbs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { createVersion, listVersions } from "../../services/versionService";
import { useKnowledgeHubStore } from "../../store/knowledgeHubStore";
import { Input } from "@/components/ui/input";
import { useKnowledgeHub } from "@/hooks/useKnowledgeHub.tsx";
import { handleApiError } from "@/utils/errorHandler";
import { knowledgeHubService } from "@/services/knowledgeHubService";
import { ContentImport } from "../ContentImport/ContentImport";
import { PdfViewer } from "../PdfViewer/PdfViewer";
import { BlockRenderer } from "../ContentBlocks/BlockRenderer";
import { ImportReportBanner } from "../ContentBlocks/ImportReportBanner";
import type { ContentImportReport, DocBlock } from "../../types/knowledgeContent";
import {
  base64ToBlob,
  extractInlineMedia,
  generateUniqueFilename,
  htmlToMarkdown,
  markdownToHtml,
  replaceInlineMediaUrls,
  sanitizeHtml,
  validateFile,
} from "../../utils/mediaHandling";

import { 
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function sharedContentText(row: Record<string, any>): string {
  const raw = String(row.content_text ?? row.content_html ?? row.value_text ?? "");
  if (typeof DOMParser === "undefined") return raw.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const doc = new DOMParser().parseFromString(raw, "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

export function ArticleEditor({
  article,
  breadcrumbItems = [],
  onBreadcrumbClick,
  onRefresh,
}: {
  article: DocArticle;
  breadcrumbItems?: BreadcrumbItem[];
  onBreadcrumbClick?: (id: string) => void;
  onRefresh: () => void;
}) {
  const { productId, userRole, setIsAutoSaving, setLastAutoSavedAt, articleSetupMode, setArticleSetupMode } = useKnowledgeHubStore();
  const userId = localStorage.getItem("auth_user_id") || "dynamic_user_id";
  // Per-user lock (Q3): only the locker may edit; everyone else is read-only
  const lockedByOther = !!article.isLocked && !!article.lockedBy && article.lockedBy !== userId;
  const { 
    saveContent, 
    saving, 
    restoreVersion, 
    publishCategory,
    getArticleVersions,
    getArticleVersionDetails,
    setArticleVisibility,
    lockArticle
  } = useKnowledgeHub(userId, productId);
  
  const [titleValue, setTitleValue] = useState(article.articleName);
  const [summary, setSummary] = useState(article.summary ?? '');
  // Toolbox option toggles. Mirrored locally so the control reflects the
  // change immediately, then reconciled on refresh.
  const [visibilityOn, setVisibilityOn] = useState<boolean>(!!article.articleHideShow);
  const [lockOn, setLockOn] = useState<boolean>(!!article.isLocked);
  const [seoIndexOn, setSeoIndexOn] = useState<boolean>(true);
  const [optionBusy, setOptionBusy] = useState(false);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [contentValue, setContentValue] = useState(article.content || '');
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'draft' | 'published'>(
    (article.articleStatus === 'published' || (article.articleStatus as string) === 'Published') ? 'published' : 'draft'
  );


  const [contentType, setContentType] = useState<'html' | 'markdown' | 'text'>(article.contentType || 'html');
  const [viewMode, setViewMode] = useState<"editor" | "preview">("editor");
  const [setupStep, setSetupStep] = useState<'mode-selection' | 'manual-setup' | 'editor' | 'upload' | 'preview'>(
    (!article.content || article.content === "<p></p>") ? 'mode-selection' : 'editor'
  );
  const [editorComplexity, setEditorComplexity] = useState<'basic' | 'advanced'>('advanced');
  const [showHistory, setShowHistory] = useState(false);
  const [showToolbox, setShowToolbox] = useState(false);
  const [toolboxTab, setToolboxTab] = useState<'snippets' | 'variables' | 'glossary' | 'options'>('snippets');
  // Live shared-component data for the toolbox (fetched on first tab open)
  const [toolboxVars, setToolboxVars] = useState<{ name: string; slug: string; value: string }[] | null>(null);
  const [toolboxSnippets, setToolboxSnippets] = useState<{ name: string; slug: string; content: string }[] | null>(null);
  const [toolboxGlossary, setToolboxGlossary] = useState<{ term: string; definition: string }[] | null>(null);
  const [publishedSharedRefs, setPublishedSharedRefs] = useState<PublishedSharedRef[]>([]);
  const [toolboxQuery, setToolboxQuery] = useState('');
  const [toolboxLoading, setToolboxLoading] = useState(false);
  const [versions, setVersions] = useState<DocVersion[]>([]);
  const [previewVersion, setPreviewVersion] = useState<DocVersion | null>(null);
  // Phase 7A: extraction report and the saved block document. Blocks are shown
  // in Preview while the article is unmodified; live edits fall back to HTML.
  const [importReport, setImportReport] = useState<ContentImportReport | null>(
    ((article as unknown as { importReport?: ContentImportReport })?.importReport) ?? null
  );
  const savedBlocks = useMemo<DocBlock[] | null>(() => {
    const blocks = (article as unknown as { contentBlocks?: DocBlock[] })?.contentBlocks;
    return Array.isArray(blocks) && blocks.length > 0 ? blocks : null;
  }, [article.articleId, article.content]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [importedFile, setImportedFile] = useState<File | null>(null);
  // Source PDF stored at import time: Preview and Reader View render those
  // exact pages, while the extracted text below stays editable.
  const [sourcePdf, setSourcePdf] = useState<{
    url: string | null;
    name: string | null;
    pageCount: number | null;
    headings: { text: string; level: number; page: number }[];
  }>({ url: null, name: null, pageCount: null, headings: [] });
  // Preview must show current editor state, including unsaved edits. The
  // uploaded PDF remains an optional exact-fidelity reference.
  const [showExtractedText, setShowExtractedText] = useState(true);
  // Re-extract the stored source PDF (picks up images for articles that were
  // imported before image extraction existed).
  const [reextracting, setReextracting] = useState(false);

  // An imported PDF opens on the exact document: that is the faithful view,
  // and the editable sidecar is one click away.
  useEffect(() => {
    setShowExtractedText(!sourcePdf.url);
  }, [article.articleId, sourcePdf.url]);

  const handleReextract = useCallback(async () => {
    const src = sourcePdf.url;
    if (!src || reextracting) return;
    setReextracting(true);
    const toastId = toast.loading('Re-extracting content and images from the original PDF…');
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error('Could not download the stored PDF');
      const blob = await res.blob();
      const file = new File([blob], sourcePdf.name || 'source.pdf', {
        type: blob.type || 'application/pdf',
      });
      const imported = await knowledgeHubService.importPreview({
        file,
        articleId: article.articleId,
        userId,
        productId,
      });
      const apiResponse: any = (imported as any)?.data || (imported as any);
      const extracted: any = apiResponse?.data || apiResponse;
      setImportReport(extracted?.importReport ?? null);
      const html = extracted?.content || '';
      if (!html) throw new Error('No text could be extracted from that PDF');

      setContentType('html');
      setContentValue(html);
      isDirtyRef.current = true;
      setSourcePdf((prev) => ({
        ...prev,
        url: extracted?.sourcePdfUrl || prev.url,
        name: extracted?.sourcePdfName || prev.name,
        pageCount: extracted?.pageCount ?? prev.pageCount,
        headings: Array.isArray(extracted?.headings) ? extracted.headings : prev.headings,
      }));
      const images = (html.match(/<img /g) || []).length;
      toast.success(
        images > 0
          ? `Re-extracted: ${images} image${images === 1 ? '' : 's'} recovered`
          : 'Re-extracted content from the PDF',
        { id: toastId }
      );
    } catch (err: any) {
      toast.error(err?.message || 'Re-extraction failed', { id: toastId });
    } finally {
      setReextracting(false);
    }
  }, [sourcePdf.url, sourcePdf.name, reextracting, article.articleId, userId, productId]);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  
  const isDirtyRef = useRef(false);
  const attachmentsInputRef = useRef<HTMLInputElement | null>(null);
  const lastLoadedIdRef = useRef<string | null>(null);
  // Draft version this tab is editing. Sent with every save so the server can
  // reject a save built on a version someone else has already replaced.
  const baseVersionRef = useRef<string | null>(article.draftVersionId ?? null);
  // Toolbox → editor cursor insertion (populated by TiptapEditor)
  const toolboxInsertRef = useRef<((text: string) => void) | null>(null);

  /** Insert toolbox content at the cursor; fallback appends when the
      Tiptap editor isn't mounted (non-HTML modes). */
  const insertFromToolbox = useCallback((text: string) => {
    if (toolboxInsertRef.current) {
      toolboxInsertRef.current(text);
      return;
    }
    setContentValue((prev) => (prev || '') + text);
    isDirtyRef.current = true;
  }, []);

  // Display current published shared-component values in the editor. The
  // Tiptap layer converts these display atoms back to placeholders on save.
  useEffect(() => {
    let cancelled = false;
    const contextProductId = productId || getSharedContextIds().productId;
    if (!contextProductId) {
      setPublishedSharedRefs([]);
      return;
    }
    sharedComponentsService
      .list({ productId: contextProductId, status: 'published', page: 1, limit: 100 })
      .then((data) => {
        if (cancelled) return;
        setPublishedSharedRefs(
          (data.items ?? [])
            .filter((row) => ['variable', 'snippet'].includes(String(row.type)) && String(row.slug ?? ''))
            .map((row) => ({
              type: String(row.type) as 'variable' | 'snippet',
              slug: String(row.slug),
              displayValue: String(row.type) === 'variable'
                ? String(row.value_text ?? '')
                : sharedContentText(row),
            }))
        );
      })
      .catch(() => {
        if (!cancelled) setPublishedSharedRefs([]);
      });
    return () => { cancelled = true; };
  }, [article.articleId, productId]);

  // Fetch published variables/glossary once when their tab first opens
  useEffect(() => {
    if (!showToolbox) return;
    const needsVars = toolboxTab === 'variables' && toolboxVars === null;
    const needsSnippets = toolboxTab === 'snippets' && toolboxSnippets === null;
    const needsGlos = toolboxTab === 'glossary' && toolboxGlossary === null;
    if (!needsVars && !needsSnippets && !needsGlos) return;
    let cancelled = false;
    setToolboxLoading(true);
    const { productId } = getSharedContextIds();
    sharedComponentsService
      .list({ productId, status: 'published', page: 1, limit: 100 })
      .then((data) => {
        if (cancelled) return;
        const rows = data.items ?? [];
        if (needsVars) {
          setToolboxVars(
            rows
              .filter((r) => String(r.type) === 'variable')
              .map((r) => ({
                name: String(r.name ?? r.slug ?? ''),
                slug: String(r.slug ?? ''),
                value: String(r.value_text ?? ''),
              }))
          );
        }
        if (needsSnippets) {
          setToolboxSnippets(
            rows
              .filter((r) => String(r.type) === 'snippet')
              .map((r) => ({
                name: String(r.name ?? r.slug ?? ''),
                slug: String(r.slug ?? ''),
                content: sharedContentText(r),
              }))
          );
        }
        if (needsGlos) {
          setToolboxGlossary(
            rows
              .filter((r) => String(r.type) === 'glossary')
              .map((r) => ({
                term: String(r.term ?? r.name ?? ''),
                definition: String(r.definition ?? ''),
              }))
          );
        }
      })
      .catch(() => {
        if (cancelled) return;
        if (needsVars) setToolboxVars([]);
        if (needsSnippets) setToolboxSnippets([]);
        if (needsGlos) setToolboxGlossary([]);
      })
      .finally(() => {
        if (!cancelled) setToolboxLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showToolbox, toolboxTab, toolboxVars, toolboxSnippets, toolboxGlossary]);

  // RESET ON ARTICLE CHANGE
  const refreshVersions = useCallback(async () => {
    if (!article.articleId) return;
    try {
      const res = await getArticleVersions(article.articleId);
      let versionsList: any[] = [];
      if (res && (res as any).versions) {
        versionsList = (res as any).versions;
      } else if (Array.isArray(res)) {
        versionsList = res;
      }
      // Normalize versions to use article_content if content is missing
      const normalizedVersions = versionsList.map((v: any) => ({
        ...v,
        content: v.content || v.article_content
      }));
      setVersions(normalizedVersions);
    } catch (err) {
      console.error("Failed to load versions", err);
    }
  }, [article.articleId, getArticleVersions]);

  useEffect(() => {
    if (!article.articleId) return;
    if (lastLoadedIdRef.current === article.articleId) return;
    lastLoadedIdRef.current = article.articleId;

    baseVersionRef.current = article.draftVersionId ?? null;
    setTitleValue(article.articleName);
    setSummary(article.summary ?? '');
    setVisibilityOn(!!article.articleHideShow);
    setLockOn(!!article.isLocked);
    setContentValue(article.content || '');
    setContentType(article.contentType || 'html');
    setSaveStatus((article.articleStatus === 'published' || (article.articleStatus as string) === 'Published') ? 'published' : 'draft');
    setSetupStep((!article.content || article.content === "<p></p>") ? 'mode-selection' : 'editor');
    setAttachments([]);
    isDirtyRef.current = false;
    setSourcePdf({
      url: article.sourcePdfUrl ?? null,
      name: article.sourcePdfName ?? null,
      pageCount: article.pageCount ?? null,
      headings: Array.isArray(article.headings) ? article.headings : [],
    });
    // Preview content starts as the current editor HTML; the sourcePdf effect
    // above then switches an imported article to the exact-PDF view.
    setShowExtractedText(true);

    refreshVersions();
  // Only article identity drives hydration. `refreshVersions` is intentionally
  // excluded: it changes identity on every refetch and re-running this effect
  // would reset setupStep/content back to "mode selection" right after an
  // import (the unsaved article still has no persisted content).
  }, [article.articleId, productId]);

  // LISTEN TO EXTERNAL SETUP TRIGGERS
  useEffect(() => {
    if (articleSetupMode === 'manual') {
      setSetupStep('manual-setup');
      setArticleSetupMode('none');
    } else if (articleSetupMode === 'import') {
      setSetupStep('upload');
      setArticleSetupMode('none');
    }
  }, [articleSetupMode, setArticleSetupMode]);

  const normalizeContentForSave = useCallback(async () => {
    if (contentType !== "html") {
      return { contentToSave: contentValue, contentTypeToSave: contentType };
    }

    const cleanHtml = sanitizeHtml(transformBlocksToHtml(contentValue || ""));
    const inlineMedia = extractInlineMedia(cleanHtml);

    if (inlineMedia.length === 0) {
      return { contentToSave: cleanHtml, contentTypeToSave: "html" as const };
    }

    setUploadProgress(0);
    const replacements = new Map<string, string>();

    for (let i = 0; i < inlineMedia.length; i++) {
      const media = inlineMedia[i];
      const blob = base64ToBlob(media.base64, media.mimeType);
      const ext =
        media.mimeType === "image/png" ? ".png" :
        media.mimeType === "image/jpeg" ? ".jpg" :
        media.mimeType === "image/gif" ? ".gif" :
        media.mimeType === "image/webp" ? ".webp" :
        media.mimeType === "video/webm" ? ".webm" :
        ".mp4";
      const filename = generateUniqueFilename(`inline_${i}${ext}`);
      const file = new File([blob], filename, { type: media.mimeType });

      const validation = validateFile(file, media.type === "video" ? "video" : "image");
      if (!validation.isValid) {
        throw new Error(validation.error || "Invalid inline media file");
      }

      const uploadRes = await knowledgeHubService.uploadMedia(
        file,
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(productId || "")
          ? productId
          : undefined,
        userId
      );
      replacements.set(media.base64, (uploadRes as any).fileUrl);
      setUploadProgress(Math.round(((i + 1) / inlineMedia.length) * 100));
    }

    const withUrls = replaceInlineMediaUrls(cleanHtml, replacements);
    return { contentToSave: sanitizeHtml(withUrls), contentTypeToSave: "html" as const };
  }, [contentType, contentValue, transformBlocksToHtml]);

  const validateBeforeSave = useCallback(() => {
    const errors: string[] = [];
    if (!titleValue?.trim()) errors.push("Article title is required");

    const hasContent =
      contentType === "html" ? !!sanitizeHtml(contentValue || "").trim() && sanitizeHtml(contentValue || "") !== "<p></p>" :
      !!(contentValue || "").trim();
    if (!hasContent) errors.push("Content is required before saving");

    const invalidAttachments = attachments
      .map((f) => ({ file: f, validation: validateFile(f, "attachment") }))
      .filter((x) => !x.validation.isValid);
    if (invalidAttachments.length > 0) {
      errors.push(invalidAttachments[0].validation.error || "Invalid attachment");
    }

    return { valid: errors.length === 0, errors };
  }, [attachments, contentType, contentValue, titleValue]);

  const handleSave = async (status: 'draft' | 'published') => {
    if (!article.articleId) return;
    if (lockedByOther) {
      toast.error("This article is locked by another user.");
      return;
    }

    const validation = validateBeforeSave();
    if (!validation.valid) {
       validation.errors.forEach(e => toast.error(e));
       return;
    }

    setIsSaving(true);
    setSaveStatus(status);
    const toastId = toast.loading(status === 'published' ? 'Publishing article...' : 'Saving draft...');
    
    try {
      // 1. Prepare content (normalize media)
      const { contentToSave, contentTypeToSave } = await normalizeContentForSave();
      
      // 2. Call API
      const result = await saveContent({
        articleId: article.articleId,
        articleName: titleValue,
        contentType: contentTypeToSave,
        content: contentToSave,
        summary: summary.trim(),
        baseVersionId: baseVersionRef.current ?? undefined,
        file: importedFile || undefined,
        // Persist the source PDF reference (server keeps it with COALESCE).
        sourcePdfUrl: sourcePdf.url ?? undefined,
        sourcePdfName: sourcePdf.name ?? undefined,
        pageCount: sourcePdf.pageCount ?? undefined,
        pdfHeadings:
          sourcePdf.headings.length > 0 ? JSON.stringify(sourcePdf.headings) : undefined,
        attachments: attachments,
        silent: true, // We handle toast here for better UX
        publish: status === 'published'
      });

      if (result.success) {
        isDirtyRef.current = false;
        // The save created a new draft version; use it as the base for the next
        // save instead of waiting for a refetch.
        const nextDraftVersionId = (result.data as any)?.data?.draftVersionId;
        if (typeof nextDraftVersionId === "string") {
          baseVersionRef.current = nextDraftVersionId;
        }
        setImportedFile(null); // Clear imported file after save
        toast.success(status === 'published' ? 'Article published successfully' : 'Article draft saved successfully', { id: toastId });
        onRefresh();

        // Refresh the version list so newly created versions show immediately
        refreshVersions();
      } else {
        // Backend error message already toasted by saveContent via handleApiError
        toast.dismiss(toastId);
      }
    } catch (error: any) {
      console.error("Save failed", error);
      toast.dismiss(toastId);
      handleApiError(error);
    } finally {
      setIsSaving(false);
      setUploadProgress(0);
    }
  };

  // --- Toolbox option toggles (visibility / lock / SEO) --------------------
  // SEO state lives in article metadata, which is not part of the article
  // payload, so it is loaded when the options tab is first opened.
  useEffect(() => {
    if (toolboxTab !== 'options' || !showToolbox || !article.articleId) return;
    let cancelled = false;
    knowledgeHubService
      .getArticleMetadata(article.articleId, { productId })
      .then((res: any) => {
        if (cancelled) return;
        const noIndex = res?.data?.metadata?.seo?.noIndex;
        setSeoIndexOn(!(noIndex === true));
      })
      .catch(() => {
        // Leave the default (indexable) if metadata cannot be read.
      });
    return () => {
      cancelled = true;
    };
  }, [toolboxTab, showToolbox, article.articleId, productId]);

  const handleToggleVisibility = async () => {
    if (optionBusy) return;
    const next = !visibilityOn;
    setOptionBusy(true);
    try {
      const res = await setArticleVisibility(article.articleId, next);
      if (res.success) {
        setVisibilityOn(next);
        toast.success(next ? 'Article is now public' : 'Article hidden from readers');
      }
    } finally {
      setOptionBusy(false);
    }
  };

  const handleToggleLock = async () => {
    if (optionBusy) return;
    const next = !lockOn;
    setOptionBusy(true);
    try {
      const res = await lockArticle(article.articleId, next);
      if (res.success) {
        setLockOn(next);
        toast.success(next ? 'Article locked for editing' : 'Article unlocked');
        onRefresh();
      }
    } finally {
      setOptionBusy(false);
    }
  };

  const handleToggleSeo = async () => {
    if (optionBusy) return;
    const next = !seoIndexOn;
    setOptionBusy(true);
    try {
      await knowledgeHubService.saveArticleMetadata(article.articleId, {
        productId,
        seo: { noIndex: !next },
      });
      setSeoIndexOn(next);
      toast.success(next ? 'Search indexing enabled' : 'Search indexing disabled');
    } catch (error) {
      handleApiError(error);
    } finally {
      setOptionBusy(false);
    }
  };

  // Export uses the server renderer (same content the reader gets), not the
  // browser's print dialog, so PDF/DOCX stay consistent with Reader View.
  const handleExport = async (format: ExportFormat) => {
    if (exporting) return;
    setExporting(format);
    try {
      await downloadArticleExport(
        article.articleId,
        titleValue || article.articleName,
        format,
        saveStatus
      );
      toast.success(`${format.toUpperCase()} export started`);
    } catch (error) {
      handleApiError(error);
    } finally {
      setExporting(null);
    }
  };

  const handleRestoreVersion = async (ver: DocVersion) => {
    if (!window.confirm(`Are you sure you want to restore to version ${ver.versionNumber}?`)) return;

    const res = await restoreVersion('article', article.articleId, String(ver.versionId), {
      status: ver.versionStatus || 'draft'
    });
    
    if (res.success) {
      // Refresh article details and versions
      onRefresh();
      refreshVersions();
      // The parent component should reload the article, which will trigger the useEffect to reset state
      toast.success(`Restored to version ${ver.versionNumber}`);
      setPreviewVersion(null);
    }
  };

  const handlePreviewVersion = async (ver: DocVersion) => {
    setPreviewLoading(true);
    try {
      const res = await getArticleVersionDetails(article.articleId, String(ver.versionId), ver.versionStatus || 'draft');
      if (res) {
        // Normalize content: use article_content if content not present
        const normalizedRes = {
          ...res,
          content: res.content || res.article_content
        };
        setPreviewVersion(normalizedRes);
      } else {
        toast.error("Failed to load version details");
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleImportSuccess = useCallback((
    extractedHtml: string,
    filename: string,
    file: File,
    media?: any[],
    meta?: any,
    pdfSource?: { url: string; name: string | null; pageCount: number | null } | null
  ) => {
     // Isolated state management for import
     const cleanTitle = filename.replace(/\.[^/.]+$/, "");
     
     // Inject content into existing editor instance
     setContentType("html");
     setContentValue(extractedHtml);

     // The PDF was already stored server-side during import; keep only its
     // reference so it is NOT re-uploaded/re-parsed on every save.
     setImportedFile(null);
     if (pdfSource?.url) {
       setSourcePdf({
         url: pdfSource.url,
         name: pdfSource.name ?? filename,
         pageCount: pdfSource.pageCount ?? meta?.pageCount ?? null,
         headings: Array.isArray(meta?.headings) ? meta.headings : [],
       });
     }
     
     // Populate title if currently empty or generic
     if (!titleValue || titleValue === "New Article") {
       setTitleValue(cleanTitle);
     }
 
     // Exit setup mode and move to editor
     setArticleSetupMode('none');
     setSetupStep("editor");
     
     toast.success("Document imported and ready for editing");
   }, [titleValue, setArticleSetupMode]);

  const handleAddAttachments = useCallback((files: FileList | null) => {
    if (!files || files.length === 0) return;
    const next = Array.from(files);
    const invalid = next
      .map((f) => ({ file: f, validation: validateFile(f, "attachment") }))
      .find((x) => !x.validation.isValid);
    if (invalid) {
      toast.error(invalid.validation.error || "Unsupported attachment");
      return;
    }
    setAttachments((prev) => [...prev, ...next]);
    toast.success(`${next.length} attachment${next.length > 1 ? "s" : ""} added`);
  }, []);

  const renderedPreviewHtml = useMemo(
    () => renderArticleHtml(contentValue, contentType),
    [contentType, contentValue]
  );

  // Shared-components render path: resolve published placeholders server-side
  // ({{variable.slug}}, [[template|snippet|component|page:slug]], glossary
  // auto-links). Falls back to the local sanitized HTML on any error.
  const [resolvedPreviewHtml, setResolvedPreviewHtml] = useState<string | null>(null);
  const previewBodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (viewMode !== "preview") {
      setResolvedPreviewHtml(null);
      return;
    }
    let cancelled = false;
    const raw =
      contentType === "html"
        ? transformBlocksToHtml(contentValue || "")
        : contentType === "markdown"
          ? transformBlocksToHtml(markdownToHtml(contentValue || ""))
          : null;
    if (raw === null) {
      setResolvedPreviewHtml(null);
      return;
    }
    const pid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(productId || "")
      ? (productId as string)
      : getSharedContextIds().productId;
    sharedComponentsService
      .resolve(raw, pid)
      .then((html) => {
        if (!cancelled) setResolvedPreviewHtml(sanitizeHtml(html));
      })
      .catch(() => {
        if (!cancelled) setResolvedPreviewHtml(null);
      });
    return () => {
      cancelled = true;
    };
  }, [viewMode, contentType, contentValue, productId, transformBlocksToHtml]);
  const previewHtml = resolvedPreviewHtml ?? renderedPreviewHtml;

  const handleChangeContentType = useCallback((nextType: "html" | "markdown" | "text") => {
    if (nextType === contentType) return;

    if (contentType === "html" && nextType === "markdown") {
      setContentValue(htmlToMarkdown(contentValue || ""));
      setContentType("markdown");
      isDirtyRef.current = true;
      return;
    }

    if (contentType === "markdown" && nextType === "html") {
      setContentValue(markdownToHtml(contentValue || ""));
      setContentType("html");
      isDirtyRef.current = true;
      return;
    }

    setContentType(nextType);
    isDirtyRef.current = true;
  }, [contentType, contentValue]);

  return (
    <div className="h-full flex flex-col bg-white dark:bg-[var(--db-bg)]">
      {/* Phase 7A: what the importer could not reproduce (dismissible). */}
      <ImportReportBanner report={importReport} onDismiss={() => setImportReport(null)} />
      {/* STICKY TOP BAR (Previous Design Pattern) */}
      <div className="h-[52px] border-b border-[var(--db-border)] px-6 flex items-center justify-between bg-[var(--db-surface)] shrink-0 z-10">
        <Breadcrumbs items={[{ id: 'root', name: 'Knowledge Hub' }, ...breadcrumbItems]} onNavigate={(id) => id === 'root' ? null : onBreadcrumbClick?.(id)} />
        
        <div className="flex items-center gap-4">
           <div className="flex bg-[var(--db-surface2)] p-1 rounded-lg border border-[var(--db-border)]">
              <button className={cn("px-4 py-1 text-xs font-bold rounded", viewMode === "editor" ? "bg-[var(--db-accent)] text-[var(--db-bg)]" : "text-[var(--db-text2)]")} onClick={() => setViewMode("editor")}>Editor</button>
              <button className={cn("px-4 py-1 text-xs font-bold rounded", viewMode === "preview" ? "bg-[var(--db-accent)] text-[var(--db-bg)]" : "text-[var(--db-text2)]")} onClick={() => setViewMode("preview")}>Preview</button>
           </div>

           <div className="flex items-center gap-2">
              <span
                className={cn(
                  "text-[10px] px-2 py-1 rounded-full uppercase tracking-widest border font-bold",
                  saveStatus === "published"
                    ? "text-green-400 border-green-400/30 bg-green-400/10"
                    : "text-yellow-500 border-yellow-500/30 bg-yellow-500/10"
                )}
              >
                {saveStatus === "published" ? "Published" : "Draft"}
              </span>
              <Button
                variant="outline"
                className="border-[var(--db-border)] text-[var(--db-text)] font-bold h-9"
                onClick={() => handleSave("draft")}
                disabled={isSaving || lockedByOther}
                data-testid="save-draft-btn"
              >
                {isSaving && saveStatus === "draft" ? <Loader2 size={16} className="animate-spin mr-2" /> : <Save size={16} className="mr-2" />}
                Save Draft
              </Button>
              <Button
                className="bg-[var(--db-accent)] text-[var(--db-bg)] font-bold h-9"
                onClick={() => handleSave("published")}
                disabled={isSaving || lockedByOther}
                data-testid="save-publish-btn"
              >
                {isSaving && saveStatus === "published" ? <Loader2 size={16} className="animate-spin mr-2" /> : null}
                Save & Publish
              </Button>
           </div>
           
           <Popover>
             <PopoverTrigger asChild>
               <button
                 className="text-[var(--db-text2)] hover:text-[var(--db-text)] transition-colors p-2 disabled:opacity-50"
                 title="Export article"
                 disabled={!!exporting}
               >
                 {exporting ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />}
               </button>
             </PopoverTrigger>
             <PopoverContent align="end" className="w-44 p-1 bg-[var(--db-surface)] border-[var(--db-border)]">
               <button
                 onClick={() => handleExport('pdf')}
                 className="w-full text-left px-3 py-2 text-xs rounded hover:bg-[var(--db-surface2)]"
               >
                 Export as PDF
               </button>
               <button
                 onClick={() => handleExport('docx')}
                 className="w-full text-left px-3 py-2 text-xs rounded hover:bg-[var(--db-surface2)]"
               >
                 Export as DOCX
               </button>
             </PopoverContent>
           </Popover>

           <button className="text-[var(--db-text2)] hover:text-[var(--db-text)] transition-colors p-2" onClick={() => { setShowToolbox(!showToolbox); setShowHistory(false); }}>
              <Plus size={20} />
           </button>
           
           <button className="text-[var(--db-text2)] hover:text-[var(--db-text)] transition-colors p-2" onClick={() => { setShowHistory(!showHistory); setShowToolbox(false); }}>
              <History size={20} />
           </button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 overflow-auto custom-scrollbar px-6 py-8 sm:px-10 lg:px-16">
            <div className="max-w-5xl mx-auto py-2 sm:py-4">
                <input
                  value={titleValue}
                  readOnly={viewMode === "preview" || lockedByOther}
                  onChange={(e) => { setTitleValue(e.target.value); isDirtyRef.current = true; }}
                  className="text-4xl font-black tracking-tight text-[var(--db-text)] mb-4 bg-transparent border-none outline-none w-full placeholder:text-[var(--db-text3)]"
                  placeholder="Article Title..."
                />
                <textarea
                  value={summary || ""}
                  readOnly={viewMode === "preview" || lockedByOther}
                  onChange={(e) => { setSummary(e.target.value); isDirtyRef.current = true; }}
                  className="text-lg text-[var(--db-text3)] mb-8 bg-transparent border-none outline-none w-full resize-none h-20 placeholder:text-[var(--db-text3)]/50"
                  placeholder="Documentation overview summary..."
                />

                {lockedByOther && viewMode === "editor" && (
                  <div
                    className="mb-6 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-400"
                    data-testid="lock-banner"
                  >
                    <Lock size={15} className="shrink-0" />
                    <span>
                      <strong>Locked</strong> by another user ({String(article.lockedBy).slice(0, 8)}…) — read-only.
                      Ask them to unlock it to make edits.
                    </span>
                  </div>
                )}
                
                <div className="h-px bg-[var(--db-border)] w-full mb-8 opacity-50" />
                <div className="pt-0">
                    {setupStep === 'mode-selection' && (
                       <div className="grid grid-cols-2 gap-6 py-10">
                          <div className="p-10 border-2 border-dashed border-[var(--db-border)] rounded-2xl bg-[var(--db-surface2)]/50 hover:border-[var(--db-accent)] transition-all cursor-pointer text-center" onClick={() => setSetupStep('manual-setup')}>
                             <FileCode size={40} className="mx-auto mb-4 text-[var(--db-accent)]" />
                             <h4 className="font-bold text-lg mb-2">Write Manually</h4>
                             <p className="text-sm text-[var(--db-text3)]">Create content from scratch</p>
                          </div>
                          <div className="p-10 border-2 border-dashed border-[var(--db-border)] rounded-2xl bg-[var(--db-surface2)]/50 hover:border-[var(--db-blue)] transition-all text-center cursor-pointer" onClick={() => setSetupStep('upload')}>
                             <Upload size={40} className="mx-auto mb-4 text-[var(--db-blue)]" />
                             <h4 className="font-bold text-lg mb-2">Import PDF / DOCX</h4>
                             <p className="text-sm text-[var(--db-text3)]">Extract content and edit before saving</p>
                          </div>
                       </div>
                    )}

                    {setupStep === 'upload' && (
                      <div className="max-w-4xl mx-auto py-10">
                        <ContentImport
                          articleId={article.articleId}
                          articleName={titleValue}
                          userId={userId}
                          productId={productId}
                          onImportSuccess={handleImportSuccess}
                          onCancel={() => setSetupStep("mode-selection")}
                          showStandalone={true}
                        />
                      </div>
                    )}

                    {(setupStep === 'editor' || setupStep === 'preview' || setupStep === 'manual-setup') && (
                       <div className="space-y-6">
                          <div className="flex items-center gap-4 mb-4">
                             <div className="flex bg-[var(--db-surface2)] p-1 rounded-lg border border-[var(--db-border)]">
                                {(['html', 'markdown', 'text'] as const).map((t) => (
                                   <button key={t} onClick={() => handleChangeContentType(t)} className={cn("px-3 py-1 text-[10px] font-bold rounded uppercase", contentType === t ? "bg-[var(--db-accent)] text-[var(--db-bg)]" : "text-[var(--db-text3)]")}>{t}</button>
                                ))}
                             </div>
                             <div className="ml-auto flex items-center gap-2">
                               <input
                                 ref={attachmentsInputRef}
                                 type="file"
                                 multiple
                                 className="hidden"
                                 accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.gif,.webp,.mp4,.webm,.zip"
                                 onChange={(e) => handleAddAttachments(e.currentTarget.files)}
                               />
                               <Button
                                 variant="outline"
                                 className="border-[var(--db-border)] h-9"
                                  onClick={() => attachmentsInputRef.current?.click()}
                                  disabled={viewMode === "preview" || lockedByOther}
                               >
                                 <FileArchive size={16} className="mr-2" />
                                 Attachments
                                 {attachments.length > 0 ? (
                                   <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-[var(--db-surface3)] border border-[var(--db-border)]">
                                     {attachments.length}
                                   </span>
) : null}
                                </Button>
                                {sourcePdf.url && (
                                  <Button
                                    variant="outline"
                                    data-testid="reextract-pdf-btn"
                                    className="border-[var(--db-border)] h-9"
                                    onClick={handleReextract}
                                    disabled={reextracting || lockedByOther}
                                    title="Rebuild this article (text + images) from the stored PDF"
                                  >
                                    <RefreshCw size={16} className={`mr-2 ${reextracting ? 'animate-spin' : ''}`} />
                                    {reextracting ? 'Re-extracting…' : 'Re-extract from PDF'}
                                  </Button>
                                )}
                              </div>
                             <button className="text-[var(--db-text3)] text-xs font-bold uppercase hover:text-[var(--db-accent)]" onClick={() => setEditorComplexity(editorComplexity === 'basic' ? 'advanced' : 'basic')}>
                                Complexity: {editorComplexity}
                             </button>
                          </div>
                          {uploadProgress > 0 && uploadProgress < 100 && (
                            <div className="w-full bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg p-3">
                              <div className="flex items-center justify-between text-xs text-[var(--db-text2)] mb-2">
                                <span className="font-bold uppercase tracking-widest">Uploading inline media</span>
                                <span>{uploadProgress}%</span>
                              </div>
                              <div className="w-full h-2 bg-[var(--db-surface3)] rounded-full overflow-hidden">
                                <div className="h-full bg-[var(--db-accent)]" style={{ width: `${uploadProgress}%` }} />
                              </div>
                            </div>
                          )}

                          {viewMode === "editor" ? (
                             <div className="min-h-[500px]">
                                {contentType === 'html' ? (
                                   <TiptapEditor content={contentValue} complexity={editorComplexity} articleId={article.articleId} userId={userId} editable={!lockedByOther} insertRef={toolboxInsertRef} publishedSharedRefs={publishedSharedRefs} onChange={(h) => { isDirtyRef.current = true; setContentValue(h); }} />
                                ) : (
                                   <textarea value={contentValue} onChange={(e) => { isDirtyRef.current = true; setContentValue(e.target.value); }} className="w-full h-[500px] bg-[var(--db-surface2)] border border-[var(--db-border)] p-4 rounded-lg font-mono text-sm" />
                                )}
                             </div>
                          ) : (
                             <div className="space-y-4">
                                {sourcePdf.url ? (
                                   <>
                                      <div
                                         className="inline-flex bg-[var(--db-surface2)] p-1 rounded-lg border border-[var(--db-border)]"
                                         data-testid="preview-mode-toggle"
                                      >
                                         <button
                                            data-testid="preview-mode-pdf"
                                            onClick={() => setShowExtractedText(false)}
                                            className={cn(
                                               "px-3 py-1 text-[10px] font-bold rounded uppercase transition-colors",
                                               !showExtractedText
                                                  ? "bg-[var(--db-accent)] text-[var(--db-bg)]"
                                                  : "text-[var(--db-text3)] hover:text-[var(--db-text)]"
                                            )}
                                         >
                                            Original PDF
                                         </button>
                                         <button
                                            data-testid="preview-mode-text"
                                            onClick={() => setShowExtractedText(true)}
                                            className={cn(
                                               "px-3 py-1 text-[10px] font-bold rounded uppercase transition-colors",
                                               showExtractedText
                                                  ? "bg-[var(--db-accent)] text-[var(--db-bg)]"
                                                  : "text-[var(--db-text3)] hover:text-[var(--db-text)]"
                                            )}
                                         >
                                            Editable article
                                         </button>
                                      </div>
                                      {showExtractedText ? (
                                        savedBlocks && !isDirtyRef.current ? (
                                          <BlockRenderer blocks={savedBlocks} className="min-h-[500px]" />
                                        ) : (
                                          <div ref={previewBodyRef} className="prose prose-invert prose-document tiptap-docbase max-w-none min-h-[500px]" dangerouslySetInnerHTML={{ __html: previewHtml }} />
                                        )
                                      ) : (
                                        <PdfViewer
                                           src={sourcePdf.url}
                                           pageCount={sourcePdf.pageCount ?? undefined}
                                           title={titleValue}
                                           layout="inline"
                                        />
                                      )}
                                   </>
                                ) : (
                                   savedBlocks && !isDirtyRef.current ? (
                                     <BlockRenderer blocks={savedBlocks} className="min-h-[500px]" />
                                   ) : (
                                     <div ref={previewBodyRef} className="prose prose-invert prose-document tiptap-docbase max-w-none min-h-[500px]" dangerouslySetInnerHTML={{ __html: previewHtml }} />
                                   )
                                )}
                             </div>
                          )}
                          {viewMode === "preview" && !sourcePdf.url && (
                            <GlossaryHover containerRef={previewBodyRef} html={previewHtml} />
                          )}
                       </div>
                    )}
                </div>
            </div>
        </div>

        {/* SIDE PANELS */}
        {showToolbox && (
           <div className="w-80 border-l border-[var(--db-border)] bg-[var(--db-surface)] animate-in slide-in-from-right duration-300 flex flex-col">
              <div className="p-4 border-b border-[var(--db-border)] flex items-center justify-between">
                 <span className="font-bold text-sm">Editor Toolbox</span>
                 <button onClick={() => setShowToolbox(false)}><X size={18} /></button>
              </div>
              
              <div className="flex bg-[var(--db-surface2)] p-1 m-4 rounded-lg border border-[var(--db-border)] shrink-0">
                 {(['snippets', 'variables', 'glossary', 'options'] as const).map(tab => (
                    <button 
                      key={tab} 
                      onClick={() => setToolboxTab(tab)}
                      className={cn("flex-1 py-1.5 text-[10px] font-bold rounded uppercase transition-all", toolboxTab === tab ? "bg-[var(--db-accent)] text-[var(--db-bg)]" : "text-[var(--db-text3)] hover:text-[var(--db-text)]")}
                    >
                       {tab}
                    </button>
                 ))}
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar px-4 pb-4">
                 {toolboxTab === 'snippets' && (
                    <div className="space-y-3">
                       <p className="text-[10px] text-[var(--db-text3)] uppercase font-bold tracking-widest mb-2">Published snippets</p>
                       {toolboxSnippets === null && <p className="text-xs text-[var(--db-text3)] flex items-center gap-2"><Loader2 size={12} className="animate-spin" /> Loading snippets...</p>}
                       {toolboxSnippets !== null && toolboxSnippets.length === 0 && <p className="text-xs text-[var(--db-text3)]">No published snippets yet. Create and publish one in Shared Components.</p>}
                       {toolboxSnippets?.filter((snippet) => {
                         const q = toolboxQuery.trim().toLowerCase();
                         return !q || `${snippet.name} ${snippet.slug} ${snippet.content}`.toLowerCase().includes(q);
                       }).map(snippet => (
                          <div 
                            key={snippet.slug}
                            className="p-3 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg hover:border-[var(--db-accent)] group cursor-pointer transition-all"
                            onClick={() => {
                               if (contentType === 'html') {
                                  insertFromToolbox(`[[snippet:${snippet.slug}]]`);
                                  toast.success(`${snippet.name} inserted`);
                               } else {
                                  toast.error("Snippets are optimized for HTML mode");
                               }
                            }}
                          >
                             <div className="flex items-center gap-3">
                                <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", 
                                   "bg-purple-500/10 text-purple-500"
                                )}>
                                   <FileCode size={16} />
                                </div>
                                <div>
                                   <p className="text-xs font-bold text-[var(--db-text)]">{snippet.name}</p>
                                   <p className="text-[10px] text-[var(--db-text3)] uppercase tracking-tighter font-mono">{snippet.slug}</p>
                                </div>
                             </div>
                          </div>
                       ))}
                    </div>
                 )}

                 {toolboxTab === 'variables' && (
                    <div className="space-y-3">
                       <p className="text-[10px] text-[var(--db-text3)] uppercase font-bold tracking-widest mb-2">Published Variables</p>
                       <input
                          type="text"
                          value={toolboxQuery}
                          onChange={(e) => setToolboxQuery(e.target.value)}
                          placeholder="Search variables..."
                          className="db-input w-full text-xs"
                       />
                       {toolboxVars === null && (
                          <p className="text-xs text-[var(--db-text3)] flex items-center gap-2"><Loader2 size={12} className="animate-spin" /> Loading variables...</p>
                       )}
                       {toolboxVars !== null && toolboxVars.length === 0 && (
                          <p className="text-xs text-[var(--db-text3)]">No published variables yet. Create them in Shared Components.</p>
                       )}
                       {toolboxVars !== null && toolboxVars
                          .filter((v) => {
                             const q = toolboxQuery.trim().toLowerCase();
                             if (!q) return true;
                             return v.name.toLowerCase().includes(q) || v.slug.toLowerCase().includes(q) || v.value.toLowerCase().includes(q);
                          })
                          .map((v) => (
                             <div
                                key={v.slug || v.name}
                                className="p-3 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg hover:border-[var(--db-blue)] group cursor-pointer flex items-center justify-between transition-all"
                                onClick={() => {
                                   insertFromToolbox(`{{variable.${v.slug}}}`);
                                   toast.success(`Inserted {{variable.${v.slug}}}`);
                                }}
                             >
                                <div className="flex items-center gap-3 min-w-0">
                                   <Variable size={14} className="text-[var(--db-blue)] shrink-0" />
                                   <div className="min-w-0">
                                      <p className="text-xs font-bold text-[var(--db-text)] truncate">{v.name}</p>
                                      <p className="text-[10px] font-mono text-[var(--db-text3)] truncate">{`{{variable.${v.slug}}}`}</p>
                                   </div>
                                </div>
                                <span className="text-[10px] text-[var(--db-text3)] truncate ml-2 max-w-[40%] text-right">{v.value}</span>
                             </div>
                          ))}
                       {toolboxVars !== null && toolboxVars.length > 0 && toolboxVars.filter((v) => {
                          const q = toolboxQuery.trim().toLowerCase();
                          return !q || v.name.toLowerCase().includes(q) || v.slug.toLowerCase().includes(q) || v.value.toLowerCase().includes(q);
                       }).length === 0 && (
                          <p className="text-xs text-[var(--db-text3)]">No variables match "{toolboxQuery}".</p>
                       )}
                    </div>
                 )}

                 {toolboxTab === 'glossary' && (
                    <div className="space-y-3">
                       <p className="text-[10px] text-[var(--db-text3)] uppercase font-bold tracking-widest mb-2">Glossary Terms</p>
                       <input
                          type="text"
                          value={toolboxQuery}
                          onChange={(e) => setToolboxQuery(e.target.value)}
                          placeholder="Search terms..."
                          className="db-input w-full text-xs"
                       />
                       <p className="text-[10px] text-[var(--db-text3)]">Inserting a term auto-links it to its definition on preview and publish.</p>
                       {toolboxGlossary === null && (
                          <p className="text-xs text-[var(--db-text3)] flex items-center gap-2"><Loader2 size={12} className="animate-spin" /> Loading terms...</p>
                       )}
                       {toolboxGlossary !== null && toolboxGlossary.length === 0 && (
                          <p className="text-xs text-[var(--db-text3)]">No published glossary terms yet. Create them in Shared Components.</p>
                       )}
                       {toolboxGlossary !== null && toolboxGlossary
                          .filter((g) => {
                             const q = toolboxQuery.trim().toLowerCase();
                             if (!q) return true;
                             return g.term.toLowerCase().includes(q) || g.definition.toLowerCase().includes(q);
                          })
                          .map((g) => (
                             <div
                                key={g.term}
                                className="p-3 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg hover:border-[var(--db-accent)] group cursor-pointer transition-all"
                                onClick={() => {
                                   insertFromToolbox(g.term);
                                   toast.success(`Inserted glossary term "${g.term}"`);
                                }}
                             >
                                <div className="flex items-center gap-2">
                                   <BookOpen size={14} className="text-[var(--db-accent)] shrink-0" />
                                   <p className="text-xs font-bold text-[var(--db-text)]">{g.term}</p>
                                </div>
                                <p className="text-[10px] text-[var(--db-text3)] mt-1 line-clamp-2">{g.definition || 'No definition yet.'}</p>
                             </div>
                          ))}
                       {toolboxGlossary !== null && toolboxGlossary.length > 0 && toolboxGlossary.filter((g) => {
                          const q = toolboxQuery.trim().toLowerCase();
                          return !q || g.term.toLowerCase().includes(q) || g.definition.toLowerCase().includes(q);
                       }).length === 0 && (
                          <p className="text-xs text-[var(--db-text3)]">No terms match "{toolboxQuery}".</p>
                       )}
                    </div>
                 )}

                 {toolboxTab === 'options' && (
                    <div className="space-y-6">
                       <div className="space-y-3">
                          <p className="text-[10px] text-[var(--db-text3)] uppercase font-bold tracking-widest">Article Metadata</p>
                          <div className="space-y-2">
                             <label className="text-[10px] text-[var(--db-text3)] uppercase">Visibility</label>
                             <div className="flex items-center gap-3 p-3 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg">
                                <Eye size={14} className={visibilityOn ? "text-[var(--db-accent)]" : "text-[var(--db-text3)]"} />
                                 <button type="button" onClick={handleToggleVisibility} disabled={optionBusy} className="text-xs flex-1 text-left disabled:opacity-60">
                                   {visibilityOn ? 'Public on Knowledge Hub' : 'Hidden from readers'}
                                 </button>
                                 <button
                                   type="button"
                                   onClick={handleToggleVisibility}
                                   disabled={optionBusy}
                                   aria-pressed={visibilityOn}
                                   aria-label="Toggle article visibility"
                                   className={cn("w-8 h-4 rounded-full relative transition-colors disabled:opacity-60", visibilityOn ? "bg-[var(--db-accent)]" : "bg-[var(--db-surface3)]")}
                                 >
                                    <span className={cn("absolute top-1 w-2 h-2 rounded-full transition-all", visibilityOn ? "right-1 bg-[var(--db-bg)]" : "left-1 bg-[var(--db-text3)]")} />
                                 </button>
                             </div>
                          </div>
                          <div className="space-y-2">
                             <label className="text-[10px] text-[var(--db-text3)] uppercase">Search Engine Indexing</label>
                             <div className="flex items-center gap-3 p-3 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg">
                                <Target size={14} className={seoIndexOn ? "text-[var(--db-accent)]" : "text-[var(--db-text3)]"} />
                                 <button type="button" onClick={handleToggleSeo} disabled={optionBusy} className="text-xs flex-1 text-left disabled:opacity-60">
                                   {seoIndexOn ? 'Allow SEO indexing' : 'Excluded from search engines'}
                                 </button>
                                 <button
                                   type="button"
                                   onClick={handleToggleSeo}
                                   disabled={optionBusy}
                                   aria-pressed={seoIndexOn}
                                   aria-label="Toggle search engine indexing"
                                   className={cn("w-8 h-4 rounded-full relative transition-colors disabled:opacity-60", seoIndexOn ? "bg-[var(--db-accent)]" : "bg-[var(--db-surface3)]")}
                                 >
                                    <span className={cn("absolute top-1 w-2 h-2 rounded-full transition-all", seoIndexOn ? "right-1 bg-[var(--db-bg)]" : "left-1 bg-[var(--db-text3)]")} />
                                 </button>
                             </div>
                          </div>
                       </div>

                       <div className="space-y-3">
                          <p className="text-[10px] text-[var(--db-text3)] uppercase font-bold tracking-widest">Permissions</p>
                          <div className="flex items-center gap-3 p-3 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg">
                             <Lock size={14} className="text-yellow-500" />
                             <span className="text-xs flex-1">{lockOn ? 'Locked for editing' : 'Lock for editing'}</span>
                              <button
                                type="button"
                                onClick={handleToggleLock}
                                disabled={optionBusy}
                                className="text-[10px] font-bold text-[var(--db-accent)] disabled:opacity-60"
                              >
                                {lockOn ? 'DISABLE' : 'ENABLE'}
                              </button>
                          </div>
                       </div>

                       <div className="space-y-3">
                          <p className="text-[10px] text-[var(--db-text3)] uppercase font-bold tracking-widest">Technical Details</p>
                          <div className="p-4 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg space-y-4">
                             <div className="space-y-1">
                                <p className="text-[10px] text-[var(--db-text3)] uppercase">Article ID</p>
                                <p className="text-xs font-mono break-all text-[var(--db-text2)]">{article.articleId}</p>
                             </div>
                             <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1">
                                   <p className="text-[10px] text-[var(--db-text3)] uppercase">Status</p>
                                   <p className="text-xs font-bold text-[var(--db-text)] capitalize">{article.articleStatus}</p>
                                </div>
                                <div className="space-y-1">
                                   <p className="text-[10px] text-[var(--db-text3)] uppercase">Level</p>
                                   <p className="text-xs font-bold text-[var(--db-text)] capitalize">{article.articleLevel}</p>
                                </div>
                             </div>
                             <div className="space-y-1">
                                <p className="text-[10px] text-[var(--db-text3)] uppercase">Slug</p>
                                <p className="text-xs text-[var(--db-text2)]">{article.slug}</p>
                             </div>
                             <div className="space-y-1">
                                <p className="text-[10px] text-[var(--db-text3)] uppercase">Created Date</p>
                                <p className="text-xs text-[var(--db-text2)]">{new Date(article.createdDate).toLocaleString()}</p>
                             </div>
                             <div className="space-y-1">
                                <p className="text-[10px] text-[var(--db-text3)] uppercase">Last Saved</p>
                                <p className="text-xs text-[var(--db-text2)]">{new Date(article.lastSavedAt).toLocaleString()}</p>
                             </div>
                          </div>
                       </div>
                    </div>
                 )}
              </div>
           </div>
        )}

        {showHistory && (
           <div className="w-80 border-l border-[var(--db-border)] bg-[var(--db-surface)] animate-in slide-in-from-right duration-300">
              <div className="p-4 border-b border-[var(--db-border)] flex items-center justify-between">
                 <span className="font-bold text-sm">Version History</span>
                 <button onClick={() => setShowHistory(false)}><X size={18} /></button>
              </div>
              <div className="p-4 space-y-3 overflow-y-auto custom-scrollbar h-[calc(100%-53px)]">
                 {versions.length === 0 ? (
                    <div className="text-center py-10">
                       <History size={32} className="mx-auto mb-2 text-[var(--db-text3)] opacity-20" />
                       <p className="text-xs text-[var(--db-text3)]">No versions found</p>
                    </div>
                 ) : versions.map(v => (
                    <div 
                      key={v.versionId} 
                      className={cn(
                        "p-3 bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-lg hover:border-[var(--db-accent)] group transition-all",
                        v.isCurrent && "border-[var(--db-accent)] bg-[var(--db-accent)]/5"
                      )}
                    >
                       <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2">
                             <span className="text-xs font-bold">V{v.versionNumber}</span>
                             {v.isCurrent && <span className="text-[8px] bg-[var(--db-accent)] text-[var(--db-bg)] px-1 rounded">CURRENT</span>}
                             {v.isDraft && <span className="text-[8px] border border-yellow-500/50 text-yellow-500 px-1 rounded">DRAFT</span>}
                          </div>
                          <span className="text-[9px] text-[var(--db-text3)]">{new Date(v.createdDate).toLocaleDateString()}</span>
                       </div>
                       
                       <div className="flex items-center gap-2 mt-3">
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="h-7 text-[10px] flex-1 border-[var(--db-border)]"
                            onClick={() => handlePreviewVersion(v)}
                          >
                             <Eye size={12} className="mr-1" /> Preview
                          </Button>
                          {!v.isCurrent && (
                            <Button 
                              size="sm" 
                              className="h-7 text-[10px] flex-1 bg-[var(--db-accent)] text-[var(--db-bg)]"
                              onClick={() => handleRestoreVersion(v)}
                            >
                               <RotateCcw size={12} className="mr-1" /> Restore
                            </Button>
                          )}
                       </div>
                    </div>
                 ))}
              </div>
           </div>
        )}
      </div>

      {/* VERSION PREVIEW MODAL */}
      {previewVersion && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
           <div className="bg-[var(--db-surface)] border border-[var(--db-border)] w-full max-w-4xl max-h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
              <div className="p-6 border-b border-[var(--db-border)] flex items-center justify-between shrink-0">
                 <div>
                    <h3 className="text-xl font-bold flex items-center gap-3">
                       Preview Version {previewVersion.versionNumber}
                       <span className={cn(
                         "text-[10px] px-2 py-0.5 rounded-full uppercase border font-bold",
                         previewVersion.versionStatus === "published"
                           ? "text-green-400 border-green-400/30 bg-green-400/10"
                           : "text-yellow-500 border-yellow-500/30 bg-yellow-500/10"
                       )}>
                         {previewVersion.versionStatus}
                       </span>
                    </h3>
                    <p className="text-xs text-[var(--db-text3)] mt-1">
                       Created by {previewVersion.createdBy} on {new Date(previewVersion.createdDate).toLocaleString()}
                    </p>
                 </div>
                 <button 
                   onClick={() => setPreviewVersion(null)}
                   className="p-2 hover:bg-[var(--db-surface2)] rounded-full transition-colors"
                 >
                    <X size={20} />
                 </button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-10 custom-scrollbar bg-white dark:bg-[var(--db-bg)]">
                 <div className="max-w-3xl mx-auto">
                    <h1 className="text-4xl font-black mb-8">{previewVersion.articleName}</h1>
                    <div 
                      className="prose dark:prose-invert max-w-none" 
                      dangerouslySetInnerHTML={{ __html: previewVersion.content || '' }} 
                    />
                 </div>
              </div>
              
              <div className="p-6 border-t border-[var(--db-border)] bg-[var(--db-surface2)] flex justify-end gap-3 shrink-0">
                 <Button variant="outline" onClick={() => setPreviewVersion(null)}>
                    Close Preview
                 </Button>
                 <Button 
                   className="bg-[var(--db-accent)] text-[var(--db-bg)] font-bold"
                   onClick={() => handleRestoreVersion(previewVersion)}
                 >
                    <RotateCcw size={16} className="mr-2" /> Restore This Version
                 </Button>
              </div>
           </div>
        </div>
      )}

      {previewLoading && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/20 backdrop-blur-[2px]">
           <div className="bg-[var(--db-surface)] p-6 rounded-2xl shadow-xl flex items-center gap-4 border border-[var(--db-border)]">
              <Loader2 size={24} className="animate-spin text-[var(--db-accent)]" />
              <span className="font-bold">Loading version content...</span>
           </div>
        </div>
      )}

      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: var(--db-border); border-radius: 10px; }
        .prose-document { 
          color: var(--db-text); 
          line-height: 1.8;
          font-size: 16px;
          font-family: 'Inter', system-ui, -apple-system, sans-serif;
        }
        .prose-document h1 { font-size: 2.5rem; font-weight: 900; margin-top: 3rem; margin-bottom: 1.5rem; color: var(--db-text); letter-spacing: -0.02em; }
        .prose-document h2 { font-size: 1.875rem; font-weight: 800; margin-top: 2.5rem; margin-bottom: 1rem; color: var(--db-text); letter-spacing: -0.01em; border-bottom: 1px solid var(--db-border); padding-bottom: 0.5rem; }
        .prose-document h3, .prose-document h4, .prose-document h5, .prose-document h6 { color: var(--db-text); }
        .prose-document p { margin-bottom: 1.5rem; opacity: 0.9; }
        .prose-document ul, .prose-document ol { margin-bottom: 1.5rem; padding-left: 2rem; }
        .prose-document li { margin-bottom: 0.75rem; }
        .prose-document strong { font-weight: 700; color: var(--db-text); }
        .prose-document blockquote { border-left: 4px solid var(--db-accent); padding: 1.5rem 2rem; font-style: italic; margin: 2rem 0; background: var(--db-surface2); border-radius: 0 12px 12px 0; }
        .prose-document img { max-width: 100%; height: auto; border-radius: 12px; margin: 2.5rem 0; box-shadow: 0 10px 30px -10px rgba(0,0,0,0.1); display: block; }
        .prose-document video { max-width: 100%; height: auto; border-radius: 16px; margin: 2.5rem 0; box-shadow: 0 20px 40px -10px rgba(0,0,0,0.2); display: block; background: #000; }
        .prose-document table { width: 100%; max-width: 100%; table-layout: auto; border-collapse: separate; border-spacing: 0; margin: 2rem 0; border: 1px solid var(--db-border); border-radius: 12px; overflow: hidden; }
        .prose-document th, .prose-document td { border-bottom: 1px solid var(--db-border); border-right: 1px solid var(--db-border); padding: .75rem 1rem; text-align: left; color: var(--db-text); overflow-wrap: anywhere; hyphens: auto; }
        .prose-document th { background: var(--db-surface2); font-weight: 800; text-transform: uppercase; font-size: 12px; letter-spacing: 0.05em; color: var(--db-text2); }
        .prose-document tr:last-child td { border-bottom: none; }
        .prose-document td:last-child, .prose-document th:last-child { border-right: none; }
        
        .db-callout { border: 1px solid var(--db-border); border-left-width: 4px; border-radius: 10px; padding: 12px 14px; margin: 16px 0; background: var(--db-surface2); }
        .db-callout-title { font-weight: 800; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 8px; }
        .db-callout-body { font-size: 13px; color: var(--db-text2); }
        .db-callout-warning { border-left-color: var(--db-yellow); }
        .db-callout-warning .db-callout-title { color: var(--db-yellow); }
        .db-callout-info { border-left-color: var(--db-blue); }
        .db-callout-info .db-callout-title { color: var(--db-blue); }
        .db-callout-tip { border-left-color: var(--db-green); }
        .db-callout-tip .db-callout-title { color: var(--db-green); }
        .db-accordion { border: 1px solid var(--db-border); border-radius: 10px; margin: 16px 0; background: var(--db-surface2); }
        .db-accordion > summary { cursor: pointer; padding: 12px 14px; font-weight: 700; color: var(--db-text); }
        .db-accordion-body { padding: 0 14px 12px 14px; color: var(--db-text2); font-size: 13px; }
      `}</style>
    </div>
  );
}
