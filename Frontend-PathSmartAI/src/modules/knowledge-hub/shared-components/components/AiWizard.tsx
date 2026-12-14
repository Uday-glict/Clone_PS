import React, { useState, useEffect } from 'react';
import {
  X, ArrowLeft, ArrowRight, Save, Send, Check, Sparkles,
  RotateCcw, Loader2, Wand2, FileText, Zap, Type, BookOpen, Layout, Puzzle,
  Plus, X as XIcon
} from 'lucide-react';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { COMPONENT_TYPE_CONFIG } from '../types/shared-components.types';
import type { ComponentType } from '../types/shared-components.types';

type AiStep = 'type-select' | 'prompt' | 'questions' | 'generate' | 'preview' | 'edit' | 'save';

interface StepDef {
  id: AiStep;
  label: string;
}

const AI_STEPS: StepDef[] = [
  { id: 'type-select', label: 'Type' },
  { id: 'prompt', label: 'Prompt' },
  { id: 'questions', label: 'Questions' },
  { id: 'generate', label: 'Generate' },
  { id: 'preview', label: 'Preview' },
  { id: 'edit', label: 'Edit' },
  { id: 'save', label: 'Save' },
];

const TYPE_SELECT_ITEMS = [
  { key: 'custom-template', label: 'Templates', icon: '📋', desc: 'Create a reusable template', accent: '#60a5fa' },
  { key: 'snippet', label: 'Snippets', icon: '✂️', desc: 'Create a content snippet', accent: '#fbbf24' },
  { key: 'variable', label: 'Variables', icon: '🔤', desc: 'Create a variable placeholder', accent: '#f472b6' },
  { key: 'glossary', label: 'Glossary', icon: '📖', desc: 'Create a glossary term', accent: '#818cf8' },
  { key: 'custom-page', label: 'Custom Pages', icon: '📄', desc: 'Create a custom page', accent: '#fb7185' },
  { key: 'custom', label: 'Custom Components', icon: '🧩', desc: 'Build a custom component', accent: '#34d399' },
];

interface TypeVisual {
  accent: string;
  icon: React.ElementType;
  label: string;
}

const TYPE_VISUALS: Record<string, TypeVisual> = {
  'custom-template': { accent: '#60a5fa', icon: FileText, label: 'Templates' },
  snippet: { accent: '#fbbf24', icon: Zap, label: 'Snippets' },
  variable: { accent: '#f472b6', icon: Type, label: 'Variables' },
  glossary: { accent: '#818cf8', icon: BookOpen, label: 'Glossary' },
  'custom-page': { accent: '#fb7185', icon: Layout, label: 'Custom Pages' },
  custom: { accent: '#34d399', icon: Puzzle, label: 'Custom Components' },
};

const TYPE_PLACEHOLDERS: Record<string, string> = {
  'custom-template': 'e.g., Create an API documentation template with sections for authentication, endpoints, rate limits, and error handling',
  snippet: 'e.g., Create a warning callout for deprecation notices that will be used across all API documentation',
  variable: 'e.g., Generate common SaaS variables like company name, product version, API base URL, and environment names',
  glossary: 'e.g., Define OAuth 2.0 authentication terms including access tokens, refresh tokens, and authorization codes',
  'custom-page': 'e.g., Create a privacy policy page with sections about data collection, cookies, user rights, and contact information',
  custom: 'e.g., Create an interactive pricing comparison table component with feature checkmarks and tiered columns',
};

const TYPE_SUGGESTIONS: Record<string, string[]> = {
  'custom-template': ['API Documentation Template', 'Quick Start Guide', 'Troubleshooting Template', 'Release Notes Template'],
  snippet: ['Deprecation Warning', 'Security Best Practices Note', 'Keyboard Shortcuts Tip', 'Common Error Fixes'],
  variable: ['SaaS Product Variables', 'API Configuration Variables', 'Environment Variables', 'Documentation Meta Variables'],
  glossary: ['Authentication Glossary', 'API Terms Glossary', 'Security Terms', 'Product Feature Glossary'],
  'custom-page': ['Privacy Policy', 'About Us Page', 'API Landing Page', 'Contact Page'],
  custom: ['Warning Callout', 'FAQ Accordion', 'Feature Comparison Table', 'Setup Steps Component'],
};

const GENERATION_MESSAGES: Record<string, string[]> = {
  'custom-template': [
    'Analyzing documentation patterns...',
    'Generating template structure...',
    'Adding placeholders...',
    'Finalizing template...',
  ],
  snippet: [
    'Understanding snippet context...',
    'Crafting content...',
    'Applying formatting...',
    'Finalizing snippet...',
  ],
  variable: [
    'Analyzing variable requirements...',
    'Generating variable definitions...',
    'Organizing by category...',
    'Finalizing variable set...',
  ],
  glossary: [
    'Researching term context...',
    'Generating definition...',
    'Finding related terms...',
    'Finalizing glossary entry...',
  ],
  'custom-page': [
    'Planning page structure...',
    'Generating sections...',
    'Writing content...',
    'Applying SEO metadata...',
  ],
  custom: [
    'Analyzing component requirements...',
    'Designing structure...',
    'Generating content...',
    'Finalizing component...',
  ],
};

const TYPE_QUESTIONS: Record<string, { key: string; label: string; type: 'select' | 'textarea' | 'text' | 'toggle'; options?: string[] }[]> = {
  'custom-template': [
    { key: 'docType', label: 'What type of documentation is this template for?', type: 'select', options: ['API Reference', 'User Guide', 'Integration', 'Troubleshooting', 'Release Notes', 'SDK Guide', 'Best Practices'] },
    { key: 'audience', label: 'Who is the target audience?', type: 'select', options: ['Developers', 'End Users', 'Administrators', 'Partners', 'All'] },
    { key: 'sections', label: 'What key sections should be included?', type: 'textarea' },
    { key: 'tone', label: 'What tone should the documentation use?', type: 'select', options: ['Technical', 'Beginner-friendly', 'Professional', 'Conversational'] },
  ],
  snippet: [
    { key: 'snippetType', label: 'What type of snippet is this?', type: 'select', options: ['Warning', 'Info', 'Tip', 'Note', 'Code Block', 'Reusable Content'] },
    { key: 'urgency', label: 'What is the urgency level?', type: 'select', options: ['Critical', 'Important', 'Informational', 'Optional'] },
    { key: 'usage', label: 'Where will this snippet be primarily used?', type: 'text' },
  ],
  variable: [
    { key: 'category', label: 'What category of variables?', type: 'select', options: ['Product', 'API', 'Company', 'Technical', 'Environment', 'Custom'] },
    { key: 'count', label: 'How many variables do you need?', type: 'select', options: ['1-3', '4-6', '7-10', '10+'] },
    { key: 'convention', label: 'What naming convention?', type: 'select', options: ['{{snake_case}}', '{{camelCase}}', '{{PascalCase}}', '{{kebab-case}}'] },
    { key: 'names', label: 'Any specific variable names you want?', type: 'textarea' },
  ],
  glossary: [
    { key: 'domain', label: 'What domain is this term from?', type: 'select', options: ['Authentication', 'API', 'Security', 'Integration', 'Product', 'Technical', 'Compliance'] },
    { key: 'collection', label: 'Is this a single term or a collection?', type: 'select', options: ['Single Term', 'Term Collection'] },
    { key: 'relatedTerms', label: 'Should include related terms?', type: 'toggle' },
  ],
  'custom-page': [
    { key: 'pageType', label: 'What type of page?', type: 'select', options: ['Privacy Policy', 'About Us', 'Contact', 'Terms of Service', 'Release Notes', 'Landing Page', 'FAQ', 'Documentation'] },
    { key: 'sectionCount', label: 'How many sections?', type: 'select', options: ['3-5', '6-8', '9-12'] },
    { key: 'seo', label: 'Include SEO metadata?', type: 'toggle' },
    { key: 'targetAudience', label: 'What is the target audience?', type: 'text' },
  ],
  custom: [
    { key: 'componentType', label: 'What type of component?', type: 'select', options: ['Warning', 'Info', 'Tip', 'Note', 'Accordion', 'Table', 'Checklist', 'FAQ', 'Timeline', 'Callout', 'Alert', 'Code Block', 'Steps', 'Custom'] },
    { key: 'complexity', label: 'How complex should it be?', type: 'select', options: ['Simple', 'Moderate', 'Complex'] },
    { key: 'interactive', label: 'Should it include interactive elements?', type: 'toggle' },
    { key: 'useCase', label: 'What is the primary use case?', type: 'textarea' },
  ],
};

function generateMockContent(type: string, prompt: string, answers: Record<string, any>): string {
  const name = prompt.split(' ').slice(0, 4).join(' ') || 'Generated Content';

  switch (type) {
    case 'custom-template':
      return `<div class="template-doc">
  <h1>${name}</h1>
  <p class="meta">Target Audience: ${answers.audience || 'All'} | Tone: ${answers.tone || 'Professional'}</p>
  <hr/>
  <section>
    <h2>Overview</h2>
    <p>Provide a brief overview of this documentation topic.</p>
  </section>
  <section>
    <h2>Getting Started</h2>
    <p>Step-by-step instructions to get started.</p>
    <pre><code>// Example code\nconsole.log("Hello World");</code></pre>
  </section>
  <section>
    <h2>Configuration</h2>
    <p>Configuration details and parameters.</p>
  </section>
  <section>
    <h2>Troubleshooting</h2>
    <p>Common issues and their solutions.</p>
  </section>
  <hr/>
  <footer>
    <p>Generated for ${answers.docType || 'Documentation'}</p>
  </footer>
</div>`;

    case 'snippet':
      return `<div class="snippet ${(answers.urgency || 'Informational').toLowerCase()}">
  <div class="snippet-header">
    <span class="badge">${answers.snippetType || 'Info'}</span>
    <span class="urgency">${answers.urgency || 'Informational'}</span>
  </div>
  <div class="snippet-body">
    <p><strong>${name}</strong></p>
    <p>${answers.usage ? `Used in: ${answers.usage}` : 'This is a reusable content snippet for your documentation.'}</p>
  </div>
</div>`;

    case 'variable':
      return `<div class="variable-set">
  <h3>${name}</h3>
  <p>Category: ${answers.category || 'General'} | Convention: ${answers.convention || '{{snake_case}}'}</p>
  <table class="variable-table">
    <thead>
      <tr><th>Variable Name</th><th>Example Value</th><th>Description</th></tr>
    </thead>
    <tbody>
      <tr><td>${(answers.convention || '{{snake_case}}').replace(/[{}]/g, '').replace('snake_case', 'company_name')}</td><td>Acme Corp</td><td>Company name</td></tr>
      <tr><td>${(answers.convention || '{{snake_case}}').replace(/[{}]/g, '').replace('snake_case', 'product_version')}</td><td>2.1.0</td><td>Current product version</td></tr>
      <tr><td>${(answers.convention || '{{snake_case}}').replace(/[{}]/g, '').replace('snake_case', 'api_base_url')}</td><td>https://api.example.com/v2</td><td>API base endpoint</td></tr>
    </tbody>
  </table>
  ${answers.names ? `<p class="custom-names">Custom names requested: ${answers.names}</p>` : ''}
</div>`;

    case 'glossary':
      return `<div class="glossary-entry">
  <h3>${name}</h3>
  <p class="domain-badge">Domain: ${answers.domain || 'General'}</p>
  <div class="definition">
    <h4>Definition</h4>
    <p>A comprehensive definition of the term with context about its usage in your documentation.</p>
  </div>
  <div class="related-terms">
    <h4>Related Terms</h4>
    <ul>
      <li>Related Term 1 - Brief description</li>
      <li>Related Term 2 - Brief description</li>
      <li>Related Term 3 - Brief description</li>
    </ul>
  </div>
  ${answers.collection === 'Term Collection' ? '<p class="collection-note">This is part of a larger term collection.</p>' : ''}
</div>`;

    case 'custom-page':
      return `<article class="custom-page">
  <header>
    <h1>${name}</h1>
    <p class="page-meta">Target Audience: ${answers.targetAudience || 'General'} | Sections: ${answers.sectionCount || '3-5'}</p>
    ${answers.seo ? '<meta name="description" content="Page description for SEO" />' : ''}
  </header>
  <section class="page-section">
    <h2>Section 1: Introduction</h2>
    <p>Introduction content for this ${answers.pageType || 'page'}.</p>
  </section>
  <section class="page-section">
    <h2>Section 2: Main Content</h2>
    <p>Main content goes here with detailed information.</p>
  </section>
  <section class="page-section">
    <h2>Section 3: Additional Information</h2>
    <p>Additional details and supporting content.</p>
  </section>
  <footer class="page-footer">
    <p>Last updated: ${new Date().toLocaleDateString()}</p>
  </footer>
</article>`;

    case 'custom':
      return `<div class="custom-component ${answers.componentType || 'Custom'.toLowerCase()} ${answers.complexity?.toLowerCase() || 'moderate'}">
  <div class="component-header">
    <span class="component-badge">${answers.componentType || 'Custom'}</span>
    <span class="complexity">${answers.complexity || 'Moderate'} Complexity</span>
  </div>
  <div class="component-body">
    <div class="component-main">
      <h3>${name}</h3>
      <p>${answers.useCase || 'Primary use case description goes here.'}</p>
      ${answers.interactive ? '<div class="interactive-element"><button class="interactive-btn">Click Me</button><div class="interactive-output">Interactive response area</div></div>' : ''}
      <div class="component-content">
        <p>This is the main content area of the ${answers.componentType || 'custom'} component.</p>
      </div>
    </div>
  </div>
</div>`;

    default:
      return `<div class="generated-content"><h3>${name}</h3><p>Generated content based on your prompt.</p></div>`;
  }
}

export function AiWizard({ onClose }: { onClose?: () => void }) {
  const { state, dispatch, addComponent, resetBuilder, setAiWizardType, setAiWizardStep, setAiWizardOpen } = useSharedComponents();
  const { builderState } = state;

  const [step, setStep] = useState<AiStep>(state.aiWizardStep || 'type-select');
  const [prompt, setPrompt] = useState('');
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [generatedContent, setGeneratedContent] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [genProgress, setGenProgress] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);

  const type = (builderState.selectedType || state.aiWizardType || 'custom') as string;
  const visual = TYPE_VISUALS[type] || TYPE_VISUALS['custom'];
  const configEntry = COMPONENT_TYPE_CONFIG[type as ComponentType];

  useEffect(() => {
    if (isGenerating) {
      const messages = GENERATION_MESSAGES[type] || GENERATION_MESSAGES['custom'];
      const msgIndex = genProgress < messages.length ? genProgress : messages.length - 1;
      const timer = setInterval(() => {
        setGenProgress((prev) => {
          const next = prev + 1;
          if (next >= messages.length * 2) {
            clearInterval(timer);
            setIsGenerating(false);
            const content = generateMockContent(type, prompt, answers);
            setGeneratedContent(content);
            setStep('preview');
            return 0;
          }
          return next;
        });
      }, 600);
      return () => clearInterval(timer);
    }
  }, [isGenerating]);

  const currentStepIndex = AI_STEPS.findIndex((s) => s.id === step);

  const handleNext = () => {
    const idx = AI_STEPS.findIndex((s) => s.id === step);
    if (idx < AI_STEPS.length - 1) {
      if (step === 'questions') {
        setIsGenerating(true);
        setGenProgress(0);
        setStep('generate');
        return;
      }
      if (step === 'generate') return;
      setStep(AI_STEPS[idx + 1].id);
    }
  };

  const handleBack = () => {
    if (step === 'generate') return;
    const idx = AI_STEPS.findIndex((s) => s.id === step);
    if (idx > 0) setStep(AI_STEPS[idx - 1].id);
  };

  const handleRegenerate = () => {
    setIsGenerating(true);
    setGenProgress(0);
    setStep('generate');
  };

  const canProceed = () => {
    switch (step) {
      case 'type-select': return builderState.selectedType !== null;
      case 'prompt': return prompt.trim().length > 0;
      case 'questions': return true;
      case 'generate': return false;
      case 'preview': return true;
      case 'edit': return generatedContent.trim().length > 0;
      case 'save':
        return (builderState.name || prompt.split(' ').slice(0, 4).join(' ')).trim().length > 0;
      default: return false;
    }
  };

  const handleAddTag = () => {
    const tag = tagInput.trim().toLowerCase();
    if (tag && !builderState.tags.includes(tag)) {
      dispatch({ type: 'SET_BUILDER_STATE', payload: { tags: [...builderState.tags, tag] } });
      setTagInput('');
    }
  };

  const handleRemoveTag = (tag: string) => {
    dispatch({ type: 'SET_BUILDER_STATE', payload: { tags: builderState.tags.filter((t: string) => t !== tag) } });
  };

  const closeWizard = () => {
    resetBuilder();
    setAiWizardStep('type-select');
    setAiWizardOpen(false);
    onClose?.();
  };

  const handleSaveDraft = () => {
    const name = builderState.name || prompt.split(' ').slice(0, 4).join(' ') || 'Untitled';
    const newComponent = {
      id: `comp-${Date.now()}`,
      name,
      description: builderState.description || prompt || 'Generated via AI Wizard',
      type: (builderState.selectedType || state.aiWizardType || 'custom') as ComponentType,
      status: 'draft' as const,
      visibility: builderState.visibility,
      category: builderState.category,
      content: generatedContent || '<p>Empty content</p>',
      tags: builderState.tags,
      createdBy: 'You',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1,
      usageCount: 0,
      usedIn: [],
      isFavorite: false,
      permissions: builderState.permissions,
      versions: [],
    };
    addComponent(newComponent);
    closeWizard();
  };

  const handlePublish = () => {
    const name = builderState.name || prompt.split(' ').slice(0, 4).join(' ') || 'Untitled';
    const newComponent = {
      id: `comp-${Date.now()}`,
      name,
      description: builderState.description || prompt || 'Generated via AI Wizard',
      type: (builderState.selectedType || state.aiWizardType || 'custom') as ComponentType,
      status: 'published' as const,
      visibility: builderState.visibility,
      category: builderState.category,
      content: generatedContent || '<p>Empty content</p>',
      tags: builderState.tags,
      createdBy: 'You',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1,
      usageCount: 0,
      usedIn: [],
      isFavorite: false,
      permissions: builderState.permissions,
      versions: [],
    };
    addComponent(newComponent);
    closeWizard();
  };

  const genMessages = GENERATION_MESSAGES[type] || GENERATION_MESSAGES['custom'];
  const genMsgIndex = Math.min(Math.floor(genProgress / 2), genMessages.length - 1);

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={closeWizard} />

      <div className="relative w-full h-full bg-[var(--db-bg)] db-fade-in flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--db-border)] bg-[var(--db-surface)]">
          <div className="flex items-center gap-4">
            <button
              onClick={closeWizard}
              className="p-1.5 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text2)]"
            >
              <X size={18} />
            </button>
            <div className="h-6 w-px bg-[var(--db-border)]" />
            <div className="flex items-center gap-2">
              <Sparkles size={18} style={{ color: visual.accent }} />
              <h2 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>
                AI Wizard
              </h2>
              {configEntry && (
                <span
                  className="text-[11px] px-2 py-0.5 rounded-full font-medium"
                  style={{ backgroundColor: `${visual.accent}18`, color: visual.accent }}
                >
                  {configEntry.label}
                </span>
              )}
            </div>
          </div>

          <button
            onClick={closeWizard}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all"
          >
            <X size={14} />
            Close
          </button>
        </div>

        <div className="flex items-center gap-0 px-6 py-3 border-b border-[var(--db-border)] bg-[var(--db-surface)]">
          {AI_STEPS.map((s, idx) => {
            const isActive = s.id === step;
            const isComplete = idx < currentStepIndex;
            return (
              <React.Fragment key={s.id}>
                <button
                  onClick={() => {
                    if (s.id === 'generate') return;
                    if (isComplete || (canProceed() && idx <= currentStepIndex + 1)) setStep(s.id);
                  }}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    isActive
                      ? 'text-white'
                      : isComplete
                      ? 'text-[var(--db-green)]'
                      : 'text-[var(--db-text2)]'
                  }`}
                  style={isActive ? { backgroundColor: visual.accent } : {}}
                >
                  <span
                    className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold"
                    style={{
                      backgroundColor: isActive ? 'rgba(255,255,255,0.2)' : isComplete ? 'var(--db-green)' : 'var(--db-surface3)',
                      color: isActive ? '#fff' : isComplete ? 'var(--db-bg)' : 'var(--db-text2)',
                    }}
                  >
                    {isComplete ? <Check size={10} /> : idx + 1}
                  </span>
                  {s.label}
                </button>
                {idx < AI_STEPS.length - 1 && (
                  <div
                    className="flex-1 h-px mx-2"
                    style={{ backgroundColor: isComplete ? 'var(--db-green)' : 'var(--db-border)' }}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-4xl mx-auto">
            {step === 'type-select' && (
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-purple-600/10">
                    <Sparkles size={20} className="text-purple-400" />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>
                      What do you want to create?
                    </h3>
                    <p className="text-sm text-[var(--db-text2)]">
                      Choose the type of content you want the AI to generate
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {TYPE_SELECT_ITEMS.map((item) => {
                    const isSelected = (builderState.selectedType || state.aiWizardType) === item.key;
                    return (
                      <button
                        key={item.key}
                        onClick={() => {
                          dispatch({ type: 'SET_BUILDER_STATE', payload: { selectedType: item.key as any } });
                          setAiWizardType(item.key as any);
                        }}
                        className={`flex items-start gap-4 p-5 rounded-xl border-2 transition-all text-left ${
                          isSelected
                            ? 'border-purple-500/50 bg-purple-600/10'
                            : 'border-[var(--db-border)] bg-[var(--db-surface2)] hover:border-[var(--db-border2)]'
                        }`}
                      >
                        <div
                          className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0"
                          style={{ backgroundColor: `${item.accent}18` }}
                        >
                          {item.icon}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-sm mb-0.5">{item.label}</div>
                          <div className="text-xs text-[var(--db-text2)]">{item.desc}</div>
                        </div>
                        {isSelected && (
                          <div className="w-6 h-6 rounded-full bg-purple-500 flex items-center justify-center shrink-0 mt-1">
                            <Check size={12} className="text-white" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 'prompt' && (
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center"
                    style={{ backgroundColor: `${visual.accent}18` }}
                  >
                    <visual.icon size={20} style={{ color: visual.accent }} />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>
                      Describe what you want to create
                    </h3>
                    <p className="text-sm text-[var(--db-text2)]">
                      Tell the AI what kind of {visual.label.toLowerCase()} content you need
                    </p>
                  </div>
                </div>

                <div>
                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder={TYPE_PLACEHOLDERS[type] || 'Describe what you want to create...'}
                    rows={5}
                    className="w-full px-5 py-4 rounded-xl bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none placeholder:text-[var(--db-text3)] resize-none leading-relaxed"
                    style={{ borderColor: prompt ? visual.accent : undefined }}
                  />
                </div>

                <div>
                  <p className="text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-3">
                    Suggestions
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(TYPE_SUGGESTIONS[type] || TYPE_SUGGESTIONS['custom']).map((suggestion) => (
                      <button
                        key={suggestion}
                        onClick={() => setPrompt(suggestion)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all border"
                        style={{
                          borderColor: `${visual.accent}40`,
                          color: visual.accent,
                          backgroundColor: `${visual.accent}0d`,
                        }}
                      >
                        <Sparkles size={12} />
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {step === 'questions' && (
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center"
                    style={{ backgroundColor: `${visual.accent}18` }}
                  >
                    <Wand2 size={20} style={{ color: visual.accent }} />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>
                      Let's refine your {visual.label.toLowerCase()}
                    </h3>
                    <p className="text-sm text-[var(--db-text2)]">
                      Answer a few questions to help the AI generate better content
                    </p>
                  </div>
                </div>

                <div className="space-y-5">
                  {(TYPE_QUESTIONS[type] || TYPE_QUESTIONS['custom']).map((q) => {
                    const val = answers[q.key] ?? '';
                    return (
                      <div key={q.key}>
                        <label className="block text-sm font-semibold text-[var(--db-text)] mb-2">
                          {q.label}
                        </label>
                        {q.type === 'select' && (
                          <select
                            value={val}
                            onChange={(e) => setAnswers((prev) => ({ ...prev, [q.key]: e.target.value }))}
                            className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none"
                          >
                            <option value="">Select...</option>
                            {(q.options || []).map((opt) => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        )}
                        {q.type === 'text' && (
                          <input
                            type="text"
                            value={val}
                            onChange={(e) => setAnswers((prev) => ({ ...prev, [q.key]: e.target.value }))}
                            placeholder="Type your answer..."
                            className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                          />
                        )}
                        {q.type === 'textarea' && (
                          <textarea
                            value={val}
                            onChange={(e) => setAnswers((prev) => ({ ...prev, [q.key]: e.target.value }))}
                            placeholder="Type your answer..."
                            rows={3}
                            className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] resize-none"
                          />
                        )}
                        {q.type === 'toggle' && (
                          <div className="flex items-center gap-3">
                            <button
                              onClick={() => setAnswers((prev) => ({ ...prev, [q.key]: !prev[q.key] }))}
                              className={`relative w-11 h-6 rounded-full transition-all ${
                                val ? 'bg-[var(--db-accent)]' : 'bg-[var(--db-surface3)]'
                              }`}
                            >
                              <span
                                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all ${
                                  val ? 'translate-x-5' : ''
                                }`}
                              />
                            </button>
                            <span className="text-sm text-[var(--db-text2)]">{val ? 'Yes' : 'No'}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 'generate' && (
              <div className="flex flex-col items-center justify-center py-20">
                <div className="relative mb-8">
                  <div
                    className="w-20 h-20 rounded-full flex items-center justify-center"
                    style={{ backgroundColor: `${visual.accent}18` }}
                  >
                    <Loader2 size={36} style={{ color: visual.accent }} className="animate-spin" />
                  </div>
                  <div
                    className="absolute -top-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center"
                    style={{ backgroundColor: visual.accent }}
                  >
                    <Sparkles size={12} className="text-white" />
                  </div>
                </div>

                <p className="text-lg font-semibold mb-2" style={{ color: visual.accent, fontFamily: 'Sora' }}>
                  {genMessages[genMsgIndex]}
                </p>
                <p className="text-sm text-[var(--db-text2)] mb-8">
                  Crafting your {visual.label.toLowerCase()} content...
                </p>

                <div className="w-64 h-2 rounded-full bg-[var(--db-surface3)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500 ease-out"
                    style={{
                      width: `${Math.min((genProgress / (genMessages.length * 2)) * 100, 100)}%`,
                      backgroundColor: visual.accent,
                    }}
                  />
                </div>

                <div className="flex gap-2 mt-6">
                  {genMessages.map((msg, i) => (
                    <div
                      key={i}
                      className="w-2 h-2 rounded-full transition-all duration-300"
                      style={{
                        backgroundColor: i <= genMsgIndex ? visual.accent : 'var(--db-surface3)',
                        transform: i === genMsgIndex ? 'scale(1.4)' : 'scale(1)',
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {step === 'preview' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{ backgroundColor: `${visual.accent}18` }}
                    >
                      <visual.icon size={20} style={{ color: visual.accent }} />
                    </div>
                    <div>
                      <h3 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>
                        Preview Generated Content
                      </h3>
                      <p className="text-sm text-[var(--db-text2)]">
                        Review the AI-generated {visual.label.toLowerCase()}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={handleRegenerate}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--db-border)] text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all"
                  >
                    <RotateCcw size={14} />
                    Regenerate
                  </button>
                </div>

                <div className="db-card p-6 space-y-4">
                  <div className="flex items-center gap-4">
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center"
                      style={{ backgroundColor: `${visual.accent}18` }}
                    >
                      <visual.icon size={24} style={{ color: visual.accent }} />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-bold text-base" style={{ fontFamily: 'Sora' }}>
                        {prompt.split(' ').slice(0, 4).join(' ') || 'Generated Content'}
                      </h3>
                      <p className="text-xs text-[var(--db-text2)]">
                        {configEntry?.label || visual.label} &middot; Generated via AI
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Sparkles size={16} style={{ color: visual.accent }} />
                      <span className="text-xs font-medium" style={{ color: visual.accent }}>AI Generated</span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[var(--db-border)] overflow-hidden bg-white">
                    <div
                      className="p-6 text-black"
                      dangerouslySetInnerHTML={{ __html: generatedContent || '<p style="color:#888;">No content generated</p>' }}
                    />
                  </div>

                  {builderState.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {builderState.tags.map((tag: string) => (
                        <span
                          key={tag}
                          className="text-[10px] px-2 py-0.5 rounded-full border border-[var(--db-border2)] text-[var(--db-text2)]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {step === 'edit' && (
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center"
                    style={{ backgroundColor: `${visual.accent}18` }}
                  >
                    <Wand2 size={20} style={{ color: visual.accent }} />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>
                      Edit Generated Content
                    </h3>
                    <p className="text-sm text-[var(--db-text2)]">
                      Fine-tune the HTML content before saving
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                    HTML Content
                  </label>
                  <textarea
                    value={generatedContent}
                    onChange={(e) => setGeneratedContent(e.target.value)}
                    rows={16}
                    className="w-full px-4 py-3 rounded-xl bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm font-mono text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] resize-none leading-relaxed"
                    spellCheck={false}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                    Live Preview
                  </label>
                  <div className="rounded-xl border border-[var(--db-border)] overflow-hidden bg-white min-h-[200px]">
                    <div
                      className="p-6 text-black"
                      dangerouslySetInnerHTML={{ __html: generatedContent || '<p style="color:#888;">No content</p>' }}
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 'save' && (
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center"
                    style={{ backgroundColor: `${visual.accent}18` }}
                  >
                    <Save size={20} style={{ color: visual.accent }} />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>
                      Save Your {visual.label}
                    </h3>
                    <p className="text-sm text-[var(--db-text2)]">
                      Finalize details before saving your generated content
                    </p>
                  </div>
                </div>

                <div className="db-card p-6 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                      Name *
                    </label>
                    <input
                      type="text"
                      value={builderState.name}
                      onChange={(e) =>
                        dispatch({ type: 'SET_BUILDER_STATE', payload: { name: e.target.value } })
                      }
                      placeholder={prompt.split(' ').slice(0, 4).join(' ') || 'Enter component name...'}
                      className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                      Description
                    </label>
                    <textarea
                      value={builderState.description}
                      onChange={(e) =>
                        dispatch({ type: 'SET_BUILDER_STATE', payload: { description: e.target.value } })
                      }
                      placeholder={prompt || 'Briefly describe this component...'}
                      rows={3}
                      className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                      Tags
                    </label>
                    <div className="flex items-center gap-2 mb-2">
                      <input
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddTag(); } }}
                        placeholder="Add a tag and press Enter..."
                        className="flex-1 px-4 py-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                      />
                      <button
                        onClick={handleAddTag}
                        className="p-2 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] transition-colors"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                    {builderState.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {builderState.tags.map((tag: string) => (
                          <span
                            key={tag}
                            className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-full border border-[var(--db-border2)] text-[var(--db-text2)]"
                          >
                            #{tag}
                            <button onClick={() => handleRemoveTag(tag)} className="hover:text-[var(--db-text)]">
                              <XIcon size={10} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                      Category
                    </label>
                    <select
                      value={builderState.category}
                      onChange={(e) =>
                        dispatch({ type: 'SET_BUILDER_STATE', payload: { category: e.target.value as any } })
                      }
                      className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50"
                    >
                      <option value="system">System Components</option>
                      <option value="product">Product Components</option>
                      <option value="my-components">My Components</option>
                      <option value="draft">Draft Components</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                      Visibility
                    </label>
                    <select
                      value={builderState.visibility}
                      onChange={(e) =>
                        dispatch({ type: 'SET_BUILDER_STATE', payload: { visibility: e.target.value as any } })
                      }
                      className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50"
                    >
                      <option value="private">Private</option>
                      <option value="team">Team</option>
                      <option value="product">Product</option>
                      <option value="global">Global</option>
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-t border-[var(--db-border)] bg-[var(--db-surface)]">
          <button
            onClick={currentStepIndex === 0 ? closeWizard : handleBack}
            disabled={step === 'generate'}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ArrowLeft size={14} />
            {currentStepIndex === 0 ? 'Cancel' : 'Back'}
          </button>

          {currentStepIndex < AI_STEPS.length - 1 && (
            <button
              onClick={handleNext}
              disabled={!canProceed()}
              className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed text-white"
              style={{ backgroundColor: visual.accent }}
            >
              {step === 'questions' ? (
                <>
                  <Sparkles size={14} />
                  Generate
                </>
              ) : (
                <>
                  Continue
                  <ArrowRight size={14} />
                </>
              )}
            </button>
          )}

          {currentStepIndex === AI_STEPS.length - 1 && (
            <div className="flex items-center gap-3">
              <button
                onClick={handleSaveDraft}
                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--db-border)] text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] transition-all"
              >
                <Save size={14} />
                Save as Draft
              </button>
              <button
                onClick={handlePublish}
                className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-bold text-white"
                style={{ backgroundColor: visual.accent }}
              >
                <Send size={14} />
                Publish
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
