import React, { useState } from 'react';
import {
  Sparkles, ArrowRight, ArrowLeft, Check, X, Plus, Trash2,
  RefreshCw, FileText, Save, FileDown, Globe, Hash, MessageSquare, Tags
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { knowledgeHubService } from '@/services/knowledgeHubService';
import { AIStepper } from './AIStepper';
import { AIQuestionCard } from './AIQuestionCard';
import type { Question } from './AIQuestionCard';
import { useKnowledgeHubStore } from '../../store/knowledgeHubStore';
import { useAuth } from '@/contexts/AuthContext';

const ARTICLE_QUESTIONS: Question[] = [
  { id: 'target-audience', label: 'Who is the target audience?', type: 'input' },
  { id: 'doc-type', label: 'What type of document is this?', type: 'select', options: [
    { value: 'guide', label: 'Guide' },
    { value: 'tutorial', label: 'Tutorial' },
    { value: 'reference', label: 'Reference' },
    { value: 'overview', label: 'Overview' },
    { value: 'how-to', label: 'How-to' },
  ]},
  { id: 'need-faq', label: 'Include an FAQ section?', type: 'toggle' },
  { id: 'need-seo', label: 'Include SEO metadata?', type: 'toggle' },
  { id: 'need-summary', label: 'Include a summary?', type: 'toggle' },
  { id: 'need-checklist', label: 'Include a checklist?', type: 'toggle' },
  { id: 'need-troubleshooting', label: 'Include troubleshooting?', type: 'toggle' },
];

const STEPS = [
  { id: 'prompt', label: 'Describe' },
  { id: 'questions', label: 'Refine' },
  { id: 'preview', label: 'Preview' },
  { id: 'edit', label: 'Edit' },
  { id: 'save', label: 'Save' },
];

interface ArticleData {
  title: string;
  summary: string;
  sections: { heading: string; content: string }[];
  faq: { question: string; answer: string }[];
  seo: { title: string; description: string; keywords: string[] };
  tags: string[];
  labels: string[];
}

interface AIArticleWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (article: ArticleData, asDraft: boolean) => void;
  createArticle?: (data: { articleName: string; categoryId: string; parentId?: string | null }) => Promise<any>;
  selectedCategoryId?: string | null;
  refreshTree?: () => void;
}

export function AIArticleWizard({ isOpen, onClose, onSave, createArticle, selectedCategoryId, refreshTree }: AIArticleWizardProps) {
  const { productId, workspaceId } = useKnowledgeHubStore();
  const { user } = useAuth();
  const userId = user?.id || '';
  const [step, setStep] = useState(0);
  const [prompt, setPrompt] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [generating, setGenerating] = useState(false);
  const [article, setArticle] = useState<ArticleData | null>(null);
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setStep(0);
    setPrompt('');
    setAnswers({});
    setGenerating(false);
    setArticle(null);
    setSaving(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handlePromptSubmit = () => {
    if (!prompt.trim()) return;
    setStep(1);
  };

  const handleAnswer = (id: string, value: string) => {
    setAnswers(prev => ({ ...prev, [id]: value }));
  };

  const handleGenerate = () => {
    setGenerating(true);
    setTimeout(() => {
      const audience = answers['target-audience'] || 'users';
      const docType = answers['doc-type'] || 'guide';
      const title = prompt || `${audience} ${docType}`;

      const generated: ArticleData = {
        title: title.charAt(0).toUpperCase() + title.slice(1),
        summary: answers['need-summary'] === 'yes'
          ? `A comprehensive ${docType} designed for ${audience}. Covers everything from basic concepts to advanced topics.`
          : '',
        sections: [
          { heading: 'Introduction', content: `Overview of the topic and why it matters for ${audience}.` },
          { heading: 'Prerequisites', content: 'What you need before getting started.' },
          { heading: 'Step-by-Step Guide', content: 'Detailed walkthrough of the process with examples.' },
          { heading: 'Best Practices', content: 'Tips and recommendations for optimal results.' },
        ],
        faq: answers['need-faq'] === 'yes'
          ? [
              { question: 'What is this guide about?', answer: `This ${docType} covers everything ${audience} needs to know.` },
              { question: 'Who should read this?', answer: `This is designed for ${audience}.` },
              { question: 'Are there any prerequisites?', answer: 'Basic understanding of the subject matter is recommended.' },
            ]
          : [],
        seo: answers['need-seo'] === 'yes'
          ? {
              title: title,
              description: `A comprehensive ${docType} for ${audience}. Learn everything you need to know.`,
              keywords: [docType, audience.toLowerCase(), 'guide', 'documentation'],
            }
          : { title: '', description: '', keywords: [] },
        tags: [docType, 'documentation', 'guide'],
        labels: ['doc-base'],
      };

      if (answers['need-checklist'] === 'yes') {
        generated.sections.push({
          heading: 'Checklist',
          content: '- [ ] Review prerequisites\n- [ ] Follow step-by-step guide\n- [ ] Verify results\n- [ ] Review best practices',
        });
      }
      if (answers['need-troubleshooting'] === 'yes') {
        generated.sections.push({
          heading: 'Troubleshooting',
          content: 'Common issues and their solutions when following this guide.',
        });
      }

      setArticle(generated);
      setGenerating(false);
      setStep(2);
    }, 2000);
  };

  const handleSave = async (asDraft: boolean) => {
    if (!article) return;
    setSaving(true);
    try {
      if (createArticle) {
        const categoryId = selectedCategoryId || null;
        if (!categoryId) {
          toast.error('Please select a category first');
          setSaving(false);
          return;
        }
        const contentHtml = article.sections
          .map(s => `<h2>${s.heading}</h2><p>${s.content}</p>`)
          .join('\n');
        const res = await createArticle({
          articleName: article.title,
          categoryId,
          parentId: null
        });
        if (res?.success) {
          const newId = res.data?.id || res.data?._id;
          if (newId) {
            // Generated body and metadata previously went to the rename/status
            // endpoint, which strips unknown keys. Write each to its own route.
            if (contentHtml) {
              await knowledgeHubService.saveArticleContent({
                articleId: newId,
                userId,
                productId,
                articleName: article.title,
                contentType: 'html',
                content: contentHtml,
                status: asDraft ? 'draft' : 'published',
              });
            }
            await knowledgeHubService.saveArticleMetadata(newId, {
              summary: article.summary,
              tags: article.tags,
              labels: article.labels,
              seo: article.seo,
              userId,
              productId,
              workspaceId,
            });
            await knowledgeHubService.updateArticleMetadata(newId, {
              status: asDraft ? 'draft' : 'published',
              userId,
            });
          }
        }
        refreshTree?.();
      }
      onSave(article, asDraft);
      toast.success(asDraft ? 'Article saved as draft' : 'Article created successfully');
      handleClose();
    } catch (e) {
      toast.error('Failed to create article');
    } finally {
      setSaving(false);
    }
  };

  const updateArticleSection = (path: string, value: any) => {
    if (!article) return;
    const updated = JSON.parse(JSON.stringify(article));
    const keys = path.split('.');
    let target: any = updated;
    for (let i = 0; i < keys.length - 1; i++) {
      target = target[keys[i]];
    }
    target[keys[keys.length - 1]] = value;
    setArticle(updated);
  };

  return (
    <Dialog open={isOpen} onOpenChange={open => !open && handleClose()}>
      <DialogContent className="sm:max-w-[780px] bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)] p-0 overflow-hidden max-h-[90vh] flex flex-col">
        <div className="p-6 border-b border-[var(--db-border)] shrink-0">
          <DialogHeader className="mb-4">
            <DialogTitle className="text-xl font-bold font-heading flex items-center gap-2">
              <Sparkles size={18} className="text-purple-400" />
              AI Article Wizard
            </DialogTitle>
            <DialogDescription className="text-[var(--db-text2)] text-sm">
              Create a complete article with AI-generated content, SEO, and metadata.
            </DialogDescription>
          </DialogHeader>
          <AIStepper steps={STEPS} currentStep={step} />
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
          {step === 0 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-3 duration-300">
              <div className="flex items-center gap-2 text-purple-400 mb-2">
                <Sparkles size={16} />
                <span className="text-sm font-semibold">Describe the article you want to create</span>
              </div>
              <div className="relative">
                <Input
                  autoFocus
                  value={prompt}
                  onChange={e => setPrompt(e.target.value)}
                  placeholder="e.g. Create onboarding guide for Nomadix"
                  className="bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)] focus-visible:ring-purple-500/50 pr-20 h-11"
                  onKeyDown={e => e.key === 'Enter' && handlePromptSubmit()}
                />
                <Button
                  size="sm"
                  disabled={!prompt.trim()}
                  onClick={handlePromptSubmit}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 text-xs gap-1 bg-purple-500 hover:bg-purple-600 text-white"
                >
                  Next <ArrowRight size={12} />
                </Button>
              </div>
              <p className="text-xs text-[var(--db-text2)]">
                Describe what you need — AI will ask follow-up questions to refine the content.
              </p>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-3 duration-300">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-purple-400">Follow-up Questions</span>
                <span className="text-xs text-[var(--db-text2)]">
                  {ARTICLE_QUESTIONS.length} questions
                </span>
              </div>
              <div className="max-h-[400px] overflow-y-auto custom-scrollbar space-y-3 pr-1">
                {ARTICLE_QUESTIONS.map((q, idx) => (
                  <AIQuestionCard
                    key={q.id}
                    question={q}
                    value={answers[q.id] || ''}
                    onChange={v => handleAnswer(q.id, v)}
                    number={idx + 1}
                    total={ARTICLE_QUESTIONS.length}
                  />
                ))}
              </div>
              <div className="flex gap-2 pt-2">
                <Button variant="ghost" size="sm" onClick={() => setStep(0)} className="text-[var(--db-text2)] text-xs">
                  Back
                </Button>
                <div className="flex-1" />
                <Button
                  size="sm"
                  onClick={handleGenerate}
                  disabled={generating}
                  className="bg-purple-500 hover:bg-purple-600 text-white gap-2"
                >
                  {generating ? (
                    <><RefreshCw size={12} className="animate-spin" /> Generating...</>
                  ) : (
                    <><Sparkles size={12} /> Generate Article</>
                  )}
                </Button>
              </div>
            </div>
          )}

          {step === 2 && article && (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-3 duration-300">
              <div className="flex items-center gap-2 text-green-400">
                <Check size={16} />
                <span className="text-sm font-semibold">AI Generated Article</span>
              </div>
              <div className="max-h-[400px] overflow-y-auto custom-scrollbar space-y-3 pr-1">
                <div className="bg-[var(--db-surface2)] rounded-xl border border-[var(--db-border)] p-4">
                  <h4 className="text-sm font-bold text-[var(--db-text)] mb-2">{article.title}</h4>
                  {article.summary && (
                    <p className="text-xs text-[var(--db-text2)] italic">{article.summary}</p>
                  )}
                </div>
                <div className="bg-[var(--db-surface2)] rounded-xl border border-[var(--db-border)] p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-purple-400">
                    <FileText size={12} /> Sections ({article.sections.length})
                  </div>
                  {article.sections.map((s, i) => (
                    <div key={i} className="text-xs">
                      <span className="font-medium text-[var(--db-text)]">{s.heading}</span>
                      <p className="text-[var(--db-text2)] mt-0.5 line-clamp-2">{s.content}</p>
                    </div>
                  ))}
                </div>
                {article.faq.length > 0 && (
                  <div className="bg-[var(--db-surface2)] rounded-xl border border-[var(--db-border)] p-4 space-y-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-yellow-400">
                      <MessageSquare size={12} /> FAQ ({article.faq.length})
                    </div>
                    {article.faq.map((f, i) => (
                      <div key={i} className="text-xs">
                        <span className="font-medium text-[var(--db-text)]">Q: {f.question}</span>
                        <p className="text-[var(--db-text2)] mt-0.5">A: {f.answer}</p>
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  {article.seo?.title && (
                    <div className="bg-[var(--db-surface2)] rounded-xl border border-[var(--db-border)] p-3">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-green-400 mb-1.5">
                        <Globe size={11} /> SEO
                      </div>
                      <p className="text-[10px] font-medium text-[var(--db-text)] truncate">{article.seo.title}</p>
                      <p className="text-[9px] text-[var(--db-text2)] line-clamp-2 mt-0.5">{article.seo.description}</p>
                    </div>
                  )}
                  <div className="bg-[var(--db-surface2)] rounded-xl border border-[var(--db-border)] p-3">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-pink-400 mb-1.5">
                      <Tags size={11} /> Tags
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {article.tags.map((t, i) => (
                        <span key={i} className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--db-surface3)] text-[var(--db-text2)]">{t}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <Button variant="ghost" size="sm" onClick={() => setStep(1)} className="text-[var(--db-text2)] text-xs">Back</Button>
                <div className="flex-1" />
                <Button size="sm" onClick={() => setStep(3)} className="bg-purple-500 hover:bg-purple-600 text-white gap-1 text-xs">
                  Edit Content <ArrowRight size={12} />
                </Button>
              </div>
            </div>
          )}

          {step === 3 && article && (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-3 duration-300">
              <div className="flex items-center gap-2 text-yellow-400">
                <Sparkles size={16} />
                <span className="text-sm font-semibold">Edit Content</span>
              </div>
              <div className="max-h-[400px] overflow-y-auto custom-scrollbar space-y-3 pr-1">
                <div className="bg-[var(--db-surface2)] rounded-xl border border-[var(--db-border)] p-4 space-y-3">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--db-text3)]">Title</label>
                  <Input
                    value={article.title}
                    onChange={e => updateArticleSection('title', e.target.value)}
                    className="bg-[var(--db-surface3)] border-[var(--db-border)] text-sm font-bold"
                  />
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--db-text3)]">Summary</label>
                  <textarea
                    value={article.summary}
                    onChange={e => updateArticleSection('summary', e.target.value)}
                    rows={3}
                    className="w-full bg-[var(--db-surface3)] border border-[var(--db-border)] rounded-md px-3 py-2 text-xs text-[var(--db-text2)] resize-none outline-none focus-visible:ring-1 focus-visible:ring-purple-500/50"
                  />
                </div>
                <div className="bg-[var(--db-surface2)] rounded-xl border border-[var(--db-border)] p-4 space-y-3">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-purple-400">Sections ({article.sections.length})</label>
                  {article.sections.map((s, i) => (
                    <div key={i} className="space-y-2 p-3 rounded-lg bg-[var(--db-surface3)] border border-[var(--db-border)]">
                      <Input
                        value={s.heading}
                        onChange={e => {
                          const updated = [...article.sections];
                          updated[i] = { ...updated[i], heading: e.target.value };
                          updateArticleSection('sections', updated);
                        }}
                        className="h-7 text-xs bg-[var(--db-surface2)] border-[var(--db-border)] font-medium"
                      />
                      <textarea
                        value={s.content}
                        onChange={e => {
                          const updated = [...article.sections];
                          updated[i] = { ...updated[i], content: e.target.value };
                          updateArticleSection('sections', updated);
                        }}
                        rows={2}
                        className="w-full bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-md p-2 text-xs resize-none outline-none focus-visible:ring-1 focus-visible:ring-purple-500/50"
                      />
                      <div className="flex gap-1">
                        <button
                          onClick={() => {
                            const updated = [...article.sections];
                            updated.splice(i, 0, { heading: 'New Section', content: '' });
                            updateArticleSection('sections', updated);
                          }}
                          className="text-[9px] px-2 py-0.5 rounded bg-[var(--db-surface2)] text-green-500 hover:bg-green-500/10"
                        >
                          + Add Above
                        </button>
                        <button
                          onClick={() => {
                            const updated = [...article.sections];
                            updated.splice(i, 1);
                            updateArticleSection('sections', updated);
                          }}
                          className="text-[9px] px-2 py-0.5 rounded bg-[var(--db-surface2)] text-red-500 hover:bg-red-500/10"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                  <button
                    onClick={() => {
                      const updated = [...article.sections, { heading: 'New Section', content: '' }];
                      updateArticleSection('sections', updated);
                    }}
                    className="flex items-center gap-1 text-xs text-purple-400 hover:text-purple-300 transition-colors"
                  >
                    <Plus size={12} /> Add Section
                  </button>
                </div>
                {article.faq.length > 0 && (
                  <div className="bg-[var(--db-surface2)] rounded-xl border border-[var(--db-border)] p-4 space-y-3">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-yellow-400">FAQ ({article.faq.length})</label>
                    {article.faq.map((f, i) => (
                      <div key={i} className="space-y-1 p-2 rounded-lg bg-[var(--db-surface3)] border border-[var(--db-border)]">
                        <Input
                          value={f.question}
                          onChange={e => {
                            const updated = [...article.faq];
                            updated[i] = { ...updated[i], question: e.target.value };
                            updateArticleSection('faq', updated);
                          }}
                          className="h-6 text-xs bg-[var(--db-surface2)] border-[var(--db-border)]"
                        />
                        <textarea
                          value={f.answer}
                          onChange={e => {
                            const updated = [...article.faq];
                            updated[i] = { ...updated[i], answer: e.target.value };
                            updateArticleSection('faq', updated);
                          }}
                          rows={2}
                          className="w-full bg-[var(--db-surface2)] border border-[var(--db-border)] rounded-md p-1.5 text-xs resize-none outline-none focus-visible:ring-1 focus-visible:ring-purple-500/50"
                        />
                      </div>
                    ))}
                  </div>
                )}
                {article.seo?.title && (
                  <div className="bg-[var(--db-surface2)] rounded-xl border border-[var(--db-border)] p-4 space-y-3">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-green-400">SEO Metadata</label>
                    <Input
                      value={article.seo.title}
                      onChange={e => updateArticleSection('seo.title', e.target.value)}
                      className="h-7 text-xs bg-[var(--db-surface3)] border-[var(--db-border)]"
                      placeholder="SEO Title"
                    />
                    <textarea
                      value={article.seo.description}
                      onChange={e => updateArticleSection('seo.description', e.target.value)}
                      rows={2}
                      className="w-full bg-[var(--db-surface3)] border border-[var(--db-border)] rounded-md p-2 text-xs resize-none outline-none focus-visible:ring-1 focus-visible:ring-purple-500/50"
                      placeholder="SEO Description"
                    />
                    <Input
                      value={article.seo.keywords.join(', ')}
                      onChange={e => updateArticleSection('seo.keywords', e.target.value.split(', '))}
                      className="h-7 text-xs bg-[var(--db-surface3)] border-[var(--db-border)]"
                      placeholder="Keywords (comma-separated)"
                    />
                  </div>
                )}
                <div className="bg-[var(--db-surface2)] rounded-xl border border-[var(--db-border)] p-4 space-y-3">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Tags</label>
                  <div className="flex flex-wrap gap-1.5">
                    {article.tags.map((t, i) => (
                      <span key={i} className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-[var(--db-surface3)] text-[var(--db-text2)]">
                        {t}
                        <button onClick={() => {
                          const updated = article.tags.filter((_, idx) => idx !== i);
                          updateArticleSection('tags', updated);
                        }} className="hover:text-red-400">
                          <X size={10} />
                        </button>
                      </span>
                    ))}
                    <button
                      onClick={() => {
                        const tag = prompt('Enter tag name:');
                        if (tag) updateArticleSection('tags', [...article.tags, tag]);
                      }}
                      className="text-[10px] px-2 py-0.5 rounded bg-[var(--db-surface3)] text-purple-400 hover:bg-purple-500/10"
                    >
                      + Add
                    </button>
                  </div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-pink-400">Labels</label>
                  <div className="flex flex-wrap gap-1.5">
                    {article.labels.map((l, i) => (
                      <span key={i} className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-[var(--db-surface3)] text-[var(--db-text2)]">
                        {l}
                        <button onClick={() => {
                          const updated = article.labels.filter((_, idx) => idx !== i);
                          updateArticleSection('labels', updated);
                        }} className="hover:text-red-400">
                          <X size={10} />
                        </button>
                      </span>
                    ))}
                    <button
                      onClick={() => {
                        const label = prompt('Enter label name:');
                        if (label) updateArticleSection('labels', [...article.labels, label]);
                      }}
                      className="text-[10px] px-2 py-0.5 rounded bg-[var(--db-surface3)] text-purple-400 hover:bg-purple-500/10"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <Button variant="ghost" size="sm" onClick={() => setStep(2)} className="text-[var(--db-text2)] text-xs">Back</Button>
                <div className="flex-1" />
              </div>
            </div>
          )}
        </div>

        {step >= 2 && step <= 3 && (
          <div className="px-6 py-3 border-t border-[var(--db-border)] bg-[var(--db-surface2)] flex items-center justify-between shrink-0">
            <span className="text-[10px] text-[var(--db-text3)]">
              Step {step + 1} of {STEPS.length}
            </span>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={handleClose} className="text-[var(--db-text2)] text-xs">
                Cancel
              </Button>
            </div>
          </div>
        )}

        {step === 4 && article && (
          <div className="px-6 py-3 border-t border-[var(--db-border)] bg-[var(--db-surface2)] flex items-center justify-between shrink-0">
            <span className="text-[10px] text-[var(--db-text3)]">Step 5 of 5</span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => handleSave(true)}
                disabled={saving}
                className="text-[var(--db-text2)] text-xs gap-1"
              >
                <FileDown size={12} /> Save Draft
              </Button>
              <Button
                size="sm"
                onClick={() => handleSave(false)}
                disabled={saving}
                className="bg-purple-500 hover:bg-purple-600 text-white gap-1 text-xs"
              >
                {saving ? (
                  <><RefreshCw size={12} className="animate-spin" /> Saving...</>
                ) : (
                  <><Save size={12} /> Create Article</>
                )}
              </Button>
            </div>
          </div>
        )}

        {step === 4 && !article && (
          <div className="px-6 py-3 border-t border-[var(--db-border)] bg-[var(--db-surface2)] flex items-center justify-between shrink-0">
            <span className="text-[10px] text-[var(--db-text3)]">Step 5 of 5</span>
            <div className="flex gap-2">
              <Button onClick={() => setStep(3)} className="bg-purple-500 hover:bg-purple-600 text-white gap-1 text-xs">
                Go to Edit <ArrowRight size={12} />
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
