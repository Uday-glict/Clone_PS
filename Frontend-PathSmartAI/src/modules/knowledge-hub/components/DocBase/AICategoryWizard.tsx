import React, { useState } from 'react';
import {
  Sparkles, ArrowRight, ArrowLeft, Check, X, Plus, Trash2,
  RefreshCw, Folder, FileText, GripVertical, Save, FileDown
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { AIStepper } from './AIStepper';
import { AIQuestionCard } from './AIQuestionCard';
import type { Question } from './AIQuestionCard';

const CATEGORY_QUESTIONS: Question[] = [
  { id: 'product-name', label: 'What is the product name?', type: 'input' },
  { id: 'doc-type', label: 'What type of documentation is this?', type: 'input' },
  { id: 'need-api', label: 'Include an API Reference section?', type: 'toggle' },
  { id: 'need-faq', label: 'Include an FAQ section?', type: 'toggle' },
  { id: 'need-troubleshooting', label: 'Include a Troubleshooting section?', type: 'toggle' },
  { id: 'need-release-notes', label: 'Include a Release Notes section?', type: 'toggle' },
  { id: 'need-user-guide', label: 'Include a User Guide section?', type: 'toggle' },
  { id: 'need-admin-guide', label: 'Include an Admin Guide section?', type: 'toggle' },
];

const STEPS = [
  { id: 'prompt', label: 'Describe' },
  { id: 'questions', label: 'Refine' },
  { id: 'preview', label: 'Preview' },
  { id: 'edit', label: 'Edit' },
  { id: 'save', label: 'Save' },
];

interface TreeNode {
  id: string;
  name: string;
  type: 'folder' | 'article';
  children: TreeNode[];
}

interface AICategoryWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (structure: TreeNode[]) => void;
  submitCategory?: (data: { categoryName: string; parentId: string | null; categoryType: string }) => Promise<any>;
  createArticle?: (data: { articleName: string; categoryId: string; parentId?: string | null }) => Promise<any>;
  refreshTree?: () => void;
}

export function AICategoryWizard({ isOpen, onClose, onSave, submitCategory, createArticle, refreshTree }: AICategoryWizardProps) {
  const [step, setStep] = useState(0);
  const [prompt, setPrompt] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [generating, setGenerating] = useState(false);
  const [generatedTree, setGeneratedTree] = useState<TreeNode[]>([]);
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setStep(0);
    setPrompt('');
    setAnswers({});
    setGenerating(false);
    setGeneratedTree([]);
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

  const handleQuestionsNext = () => {
    setGenerating(true);
    setTimeout(() => {
      const mockTree: TreeNode[] = [
        {
          id: '1', name: answers['product-name'] || prompt.slice(0, 30), type: 'folder',
          children: [
            {
              id: '1-1', name: 'Getting Started', type: 'folder',
              children: [
                { id: '1-1-1', name: 'Overview', type: 'article', children: [] },
                { id: '1-1-2', name: 'Quick Start Guide', type: 'article', children: [] },
                { id: '1-1-3', name: 'Installation', type: 'article', children: [] },
              ],
            },
            {
              id: '1-2', name: 'Core Concepts', type: 'folder',
              children: [
                { id: '1-2-1', name: 'Architecture', type: 'article', children: [] },
                { id: '1-2-2', name: 'Key Features', type: 'article', children: [] },
              ],
            },
            {
              id: '1-3', name: 'User Guide', type: 'folder',
              children: [
                { id: '1-3-1', name: 'Configuration', type: 'article', children: [] },
                { id: '1-3-2', name: 'Usage', type: 'article', children: [] },
              ],
            },
          ],
        },
      ];

      if (answers['need-api'] === 'yes') {
        mockTree[0].children.push({
          id: '1-4', name: 'API Reference', type: 'folder',
          children: [
            { id: '1-4-1', name: 'Authentication', type: 'article', children: [] },
            { id: '1-4-2', name: 'Endpoints', type: 'article', children: [] },
          ],
        });
      }
      if (answers['need-faq'] === 'yes') {
        mockTree[0].children.push({
          id: '1-5', name: 'FAQ', type: 'folder',
          children: [
            { id: '1-5-1', name: 'Common Questions', type: 'article', children: [] },
            { id: '1-5-2', name: 'Troubleshooting', type: 'article', children: [] },
          ],
        });
      }
      if (answers['need-troubleshooting'] === 'yes') {
        mockTree[0].children.push({
          id: '1-6', name: 'Troubleshooting', type: 'folder',
          children: [
            { id: '1-6-1', name: 'Common Issues', type: 'article', children: [] },
            { id: '1-6-2', name: 'Error Codes', type: 'article', children: [] },
          ],
        });
      }
      if (answers['need-release-notes'] === 'yes') {
        mockTree[0].children.push({
          id: '1-7', name: 'Release Notes', type: 'folder',
          children: [
            { id: '1-7-1', name: 'Version 2.0', type: 'article', children: [] },
            { id: '1-7-2', name: 'Changelog', type: 'article', children: [] },
          ],
        });
      }

      setGeneratedTree(mockTree);
      setGenerating(false);
      setStep(2);
    }, 2000);
  };

  const handleAddNode = (parentPath: number[]) => {
    const newTree = [...generatedTree];
    let target: TreeNode[] = newTree;
    for (let i = 0; i < parentPath.length; i++) {
      target = target[parentPath[i]].children;
    }
    target.push({
      id: `new-${Date.now()}`,
      name: 'New Section',
      type: 'folder',
      children: [],
    });
    setGeneratedTree(newTree);
  };

  const handleRemoveNode = (path: number[]) => {
    const newTree = [...generatedTree];
    let target: TreeNode[] = newTree;
    for (let i = 0; i < path.length - 1; i++) {
      target = target[path[i]].children;
    }
    target.splice(path[path.length - 1], 1);
    setGeneratedTree(newTree);
  };

  const handleRenameNode = (path: number[], newName: string) => {
    const newTree = [...generatedTree];
    let target: TreeNode[] = newTree;
    for (let i = 0; i < path.length; i++) {
      if (i === path.length - 1) {
        target[path[i]] = { ...target[path[i]], name: newName };
      } else {
        target = target[path[i]].children;
      }
    }
    setGeneratedTree(newTree);
  };

  const handleMoveUp = (path: number[]) => {
    if (path.length === 0) return;
    const idx = path[path.length - 1];
    if (idx === 0) return;
    const newTree = [...generatedTree];
    let target: TreeNode[] = newTree;
    for (let i = 0; i < path.length - 1; i++) {
      target = target[path[i]].children;
    }
    [target[idx - 1], target[idx]] = [target[idx], target[idx - 1]];
    setGeneratedTree(newTree);
  };

  const handleMoveDown = (path: number[]) => {
    if (path.length === 0) return;
    const idx = path[path.length - 1];
    const newTree = [...generatedTree];
    let target: TreeNode[] = newTree;
    for (let i = 0; i < path.length - 1; i++) {
      target = target[path[i]].children;
    }
    if (idx >= target.length - 1) return;
    [target[idx], target[idx + 1]] = [target[idx + 1], target[idx]];
    setGeneratedTree(newTree);
  };

  const createNodeRecursive = async (nodes: TreeNode[], parentId: string | null): Promise<void> => {
    for (const node of nodes) {
      if (node.type === 'folder') {
        if (!submitCategory) continue;
        try {
          const res = await submitCategory({
            categoryName: node.name,
            parentId,
            categoryType: 'folder'
          });
          if (res?.success) {
            const newId = res.data?.id || res.data?._id;
            if (newId && node.children.length > 0) {
              await createNodeRecursive(node.children, newId);
            }
          }
        } catch (e) {
          console.error(`Failed to create category "${node.name}":`, e);
          toast.error(`Failed to create category "${node.name}"`);
        }
      } else {
        // article node — needs a parent category
        if (!createArticle || !parentId) continue;
        try {
          await createArticle({
            articleName: node.name,
            categoryId: parentId,
            parentId: null
          });
        } catch (e) {
          console.error(`Failed to create article "${node.name}":`, e);
        }
      }
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await createNodeRecursive(generatedTree, null);
      toast.success('Category structure created successfully');
      onSave(generatedTree);
      refreshTree?.();
      handleClose();
    } catch (e) {
      toast.error('Failed to create structure');
    } finally {
      setSaving(false);
    }
  };

  const renderTree = (nodes: TreeNode[], path: number[] = []): React.ReactNode => (
    <div className="space-y-1">
      {nodes.map((node, idx) => {
        const currentPath = [...path, idx];
        return (
          <div key={node.id} className="space-y-1">
            <div className={cn(
              "flex items-center gap-2 px-3 py-2 rounded-lg border group",
              path.length === 0
                ? "bg-purple-500/5 border-purple-500/20 text-purple-400 font-semibold"
                : "bg-[var(--db-surface2)] border-[var(--db-border)] text-[var(--db-text)]"
            )}>
              {node.type === 'folder'
                ? <Folder size={14} className="shrink-0 text-green-500" />
                : <FileText size={14} className="shrink-0 text-blue-500" />
              }
              {step === 3 ? (
                <Input
                  value={node.name}
                  onChange={e => handleRenameNode(currentPath, e.target.value)}
                  className="h-6 text-xs bg-[var(--db-surface3)] border-[var(--db-border)] px-1.5"
                />
              ) : (
                <span className="text-sm flex-1 truncate">{node.name}</span>
              )}
              {step === 3 && (
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => handleMoveUp(currentPath)} className="p-0.5 rounded hover:bg-[var(--db-surface3)] text-[var(--db-text3)] hover:text-[var(--db-text)]" title="Move Up">
                    <ArrowLeft size={12} className="rotate-90" />
                  </button>
                  <button onClick={() => handleMoveDown(currentPath)} className="p-0.5 rounded hover:bg-[var(--db-surface3)] text-[var(--db-text3)] hover:text-[var(--db-text)]" title="Move Down">
                    <ArrowRight size={12} className="rotate-90" />
                  </button>
                  <button onClick={() => handleAddNode(currentPath)} className="p-0.5 rounded hover:bg-[var(--db-surface3)] text-green-500" title="Add Child">
                    <Plus size={12} />
                  </button>
                  <button onClick={() => handleRemoveNode(currentPath)} className="p-0.5 rounded hover:bg-[var(--db-surface3)] text-red-500" title="Remove">
                    <Trash2 size={12} />
                  </button>
                </div>
              )}
            </div>
            {node.children.length > 0 && (
              <div className="ml-4 pl-3 border-l border-[var(--db-border)]">
                {renderTree(node.children, currentPath)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <Dialog open={isOpen} onOpenChange={open => !open && handleClose()}>
      <DialogContent className="sm:max-w-[720px] bg-[var(--db-surface)] border-[var(--db-border)] text-[var(--db-text)] p-0 overflow-hidden max-h-[90vh] flex flex-col">
        <div className="p-6 border-b border-[var(--db-border)] shrink-0">
          <DialogHeader className="mb-4">
            <DialogTitle className="text-xl font-bold font-heading flex items-center gap-2">
              <Sparkles size={18} className="text-purple-400" />
              AI Category Wizard
            </DialogTitle>
            <DialogDescription className="text-[var(--db-text2)] text-sm">
              Create a complete documentation structure with AI assistance.
            </DialogDescription>
          </DialogHeader>
          <AIStepper steps={STEPS} currentStep={step} />
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
          {step === 0 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-3 duration-300">
              <div className="flex items-center gap-2 text-purple-400 mb-2">
                <Sparkles size={16} />
                <span className="text-sm font-semibold">Describe your documentation structure</span>
              </div>
              <div className="relative">
                <Input
                  autoFocus
                  value={prompt}
                  onChange={e => setPrompt(e.target.value)}
                  placeholder="e.g. Create documentation structure for Nomadix"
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
                Describe what you need — AI will ask follow-up questions to refine the structure.
              </p>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-3 duration-300">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-purple-400">Follow-up Questions</span>
                <span className="text-xs text-[var(--db-text2)]">
                  Step {Math.min(1, CATEGORY_QUESTIONS.length)} of {CATEGORY_QUESTIONS.length}
                </span>
              </div>
              <div className="w-full bg-[var(--db-surface2)] rounded-full h-1.5 overflow-hidden">
                <div className="h-full bg-purple-500 rounded-full transition-all duration-500" style={{ width: '0%' }} />
              </div>
              <div className="max-h-[400px] overflow-y-auto custom-scrollbar space-y-3 pr-1">
                {CATEGORY_QUESTIONS.map((q, idx) => (
                  <AIQuestionCard
                    key={q.id}
                    question={q}
                    value={answers[q.id] || ''}
                    onChange={v => handleAnswer(q.id, v)}
                    number={idx + 1}
                    total={CATEGORY_QUESTIONS.length}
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
                  onClick={handleQuestionsNext}
                  disabled={generating}
                  className="bg-purple-500 hover:bg-purple-600 text-white gap-2"
                >
                  {generating ? (
                    <><RefreshCw size={12} className="animate-spin" /> Generating...</>
                  ) : (
                    <><Sparkles size={12} /> Generate Structure</>
                  )}
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-3 duration-300">
              <div className="flex items-center gap-2 text-green-400">
                <Check size={16} />
                <span className="text-sm font-semibold">AI Generated Structure</span>
              </div>
              <div className="max-h-[400px] overflow-y-auto custom-scrollbar border border-[var(--db-border)] rounded-xl p-4 bg-[var(--db-surface2)]/50">
                {renderTree(generatedTree)}
              </div>
              <div className="flex gap-2 pt-2">
                <Button variant="ghost" size="sm" onClick={() => setStep(1)} className="text-[var(--db-text2)] text-xs">
                  Back
                </Button>
                <div className="flex-1" />
                <Button size="sm" onClick={() => setStep(3)} className="bg-purple-500 hover:bg-purple-600 text-white gap-1 text-xs">
                  Edit Structure <ArrowRight size={12} />
                </Button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-3 duration-300">
              <div className="flex items-center gap-2 text-yellow-400">
                <Sparkles size={16} />
                <span className="text-sm font-semibold">Edit Structure</span>
              </div>
              <p className="text-xs text-[var(--db-text2)]">Hover items to add, remove, rename, or reorder.</p>
              <div className="max-h-[400px] overflow-y-auto custom-scrollbar border border-[var(--db-border)] rounded-xl p-4 bg-[var(--db-surface2)]/50">
                {renderTree(generatedTree)}
              </div>
              <div className="flex gap-2 pt-2">
                <Button variant="ghost" size="sm" onClick={() => setStep(2)} className="text-[var(--db-text2)] text-xs">
                  Back
                </Button>
                <div className="flex-1" />
                <Button size="sm" onClick={handleSave} disabled={saving} className="bg-purple-500 hover:bg-purple-600 text-white gap-1 text-xs">
                  {saving ? (
                    <><RefreshCw size={12} className="animate-spin" /> Saving...</>
                  ) : (
                    <><Save size={12} /> Save Structure</>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-3 border-t border-[var(--db-border)] bg-[var(--db-surface2)] flex items-center justify-between shrink-0">
          <span className="text-[10px] text-[var(--db-text3)]">
            Step {step + 1} of {STEPS.length}
          </span>
          <Button variant="ghost" size="sm" onClick={handleClose} className="text-[var(--db-text2)] text-xs">
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
