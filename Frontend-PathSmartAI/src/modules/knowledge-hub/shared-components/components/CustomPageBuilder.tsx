import React, { useState, useMemo, useEffect } from 'react';
import { X, Plus, Trash2, ChevronUp, ChevronDown, Save, Send, Eye, Edit3, Settings, Tag, ChevronRight, Search, Link2, Code2 } from 'lucide-react';
import DOMPurify from 'dompurify';
import { useSharedComponents } from '../store/sharedComponentsStore';
import { sharedComponentsService, getSharedContextIds, mapApiToComponent } from '../services/sharedComponentsService';

interface PageSection {
  id: string;
  title: string;
  content: string;
  expanded: boolean;
  /** 'ref' rows pick a published {type, slug}; 'html' rows are free-HTML fallback. */
  kind: 'ref' | 'html';
  refType: 'template' | 'snippet' | 'variable' | 'custom-component' | 'custom-page';
  refSlug: string;
}

const REF_TYPES: { value: PageSection['refType']; label: string }[] = [
  { value: 'template', label: 'Template' },
  { value: 'snippet', label: 'Snippet' },
  { value: 'variable', label: 'Variable' },
  { value: 'custom-component', label: 'Component' },
  { value: 'custom-page', label: 'Page' },
];

/** Escape user-controlled strings before embedding them in composed HTML. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Map a {type, slug} ref to the backend placeholder syntax for resolve. */
function refToPlaceholder(refType: PageSection['refType'], slug: string): string {
  const s = slug.trim();
  if (!s) return '';
  switch (refType) {
    case 'template':
      return `[[template:${s}]]`;
    case 'snippet':
      return `[[snippet:${s}]]`;
    case 'custom-component':
      return `[[component:${s}]]`;
    case 'custom-page':
      return `[[page:${s}]]`;
    case 'variable':
      return `{{variable.${s}}}`;
  }
}

interface SeoData {
  metaTitle: string;
  metaDescription: string;
  metaKeywords: string[];
  slug: string;
}

const PAGE_TYPES = [
  { id: 'about', label: 'About Us', icon: '🏢', description: 'Company/about page' },
  { id: 'contact', label: 'Contact Us', icon: '📞', description: 'Contact information page' },
  { id: 'privacy', label: 'Privacy Policy', icon: '🔒', description: 'Privacy policy page' },
  { id: 'terms', label: 'Terms of Service', icon: '📜', description: 'Terms page' },
  { id: 'releases', label: 'Release Notes', icon: '🚀', description: 'Release notes page' },
  { id: 'landing', label: 'Landing Page', icon: '🎯', description: 'Marketing landing page' },
  { id: 'faq', label: 'FAQ Page', icon: '❓', description: 'Frequently asked questions' },
  { id: 'custom', label: 'Custom Page', icon: '📄', description: 'Blank custom page' },
];

const PAGE_TEMPLATES: Record<string, { sections: { title: string; content: string }[]; seo: { metaTitle: string; metaDescription: string; slug: string } }> = {
  about: {
    sections: [
      { title: 'Our Story', content: '<p>We started with a mission to transform the way people interact with technology. Our journey began with a simple idea and grew into a passion-driven company that puts innovation first.</p>' },
      { title: 'Our Mission', content: '<p>To deliver exceptional value to our customers through cutting-edge solutions, unwavering quality, and a commitment to excellence in everything we do.</p>' },
      { title: 'Our Values', content: '<ul><li><strong>Innovation</strong> – We push boundaries and embrace change.</li><li><strong>Integrity</strong> – We do the right thing, always.</li><li><strong>Collaboration</strong> – We achieve more together.</li><li><strong>Excellence</strong> – We strive for the highest standards.</li></ul>' },
      { title: 'Our Team', content: '<p>Meet the dedicated professionals who make it all happen. Our diverse team brings together expertise from across the industry to deliver results that matter.</p>' },
    ],
    seo: { metaTitle: 'About Us', metaDescription: 'Learn more about our company, our mission, and the team behind our success.', slug: 'about-us' },
  },
  contact: {
    sections: [
      { title: 'Get in Touch', content: '<p>We would love to hear from you. Whether you have a question, feedback, or want to explore partnership opportunities, our team is ready to help.</p>' },
      { title: 'Contact Information', content: '<div class="contact-details"><p><strong>Email:</strong> hello@example.com</p><p><strong>Phone:</strong> +1 (555) 123-4567</p><p><strong>Address:</strong> 123 Innovation Drive, Suite 400, San Francisco, CA 94105</p></div>' },
      { title: 'Business Hours', content: '<p><strong>Monday – Friday:</strong> 9:00 AM – 6:00 PM</p><p><strong>Saturday:</strong> 10:00 AM – 4:00 PM</p><p><strong>Sunday:</strong> Closed</p>' },
      { title: 'Send Us a Message', content: '<p>Fill out the form below and we will get back to you within 24 hours.</p><form class="contact-form"><input type="text" placeholder="Your Name" /><input type="email" placeholder="Your Email" /><textarea placeholder="Your Message"></textarea><button type="submit">Send Message</button></form>' },
    ],
    seo: { metaTitle: 'Contact Us', metaDescription: 'Get in touch with our team. We are here to help with any questions or inquiries.', slug: 'contact-us' },
  },
  privacy: {
    sections: [
      { title: 'Information We Collect', content: '<p>We collect information you provide directly to us, including name, email address, and any other information you choose to share when using our services.</p><ul><li>Account registration data</li><li>Usage data and analytics</li><li>Communication preferences</li><li>Payment information (processed securely by third parties)</li></ul>' },
      { title: 'How We Use Your Information', content: '<p>Your information is used to provide, maintain, and improve our services, communicate with you, and ensure the security of our platform.</p>' },
      { title: 'Data Protection', content: '<p>We implement industry-standard security measures to protect your personal data. This includes encryption, access controls, and regular security audits.</p>' },
      { title: 'Your Rights', content: '<p>You have the right to access, correct, or delete your personal data at any time. Contact our privacy team to exercise these rights.</p>' },
      { title: 'Cookies', content: '<p>We use cookies and similar tracking technologies to enhance your experience, analyze usage patterns, and deliver personalized content.</p>' },
    ],
    seo: { metaTitle: 'Privacy Policy', metaDescription: 'Our privacy policy explains how we collect, use, and protect your personal information.', slug: 'privacy-policy' },
  },
  terms: {
    sections: [
      { title: 'Acceptance of Terms', content: '<p>By accessing or using our services, you agree to be bound by these Terms of Service. If you do not agree, please do not use our services.</p>' },
      { title: 'User Responsibilities', content: '<p>You are responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account.</p><ul><li>Provide accurate and complete information</li><li>Use services in compliance with applicable laws</li><li>Not engage in prohibited activities</li></ul>' },
      { title: 'Intellectual Property', content: '<p>All content, trademarks, and intellectual property on this platform are owned by or licensed to us. Unauthorized use is strictly prohibited.</p>' },
      { title: 'Limitation of Liability', content: '<p>We shall not be liable for any indirect, incidental, or consequential damages arising from your use of our services, to the fullest extent permitted by law.</p>' },
      { title: 'Changes to Terms', content: '<p>We reserve the right to modify these terms at any time. Users will be notified of material changes via email or through our platform.</p>' },
    ],
    seo: { metaTitle: 'Terms of Service', metaDescription: 'Read our terms of service governing the use of our platform and services.', slug: 'terms-of-service' },
  },
  releases: {
    sections: [
      { title: 'Version 2.0 — Major Update', content: '<p>We are excited to announce our biggest release yet, featuring a completely redesigned interface, enhanced performance, and powerful new features.</p><ul><li>Brand new dashboard experience</li><li>Real-time collaboration tools</li><li>Advanced analytics suite</li><li>Improved API performance (3x faster)</li></ul>' },
      { title: 'Version 1.8', content: '<p>This release focuses on quality-of-life improvements and bug fixes based on your feedback.</p><ul><li>Added dark mode support</li><li>Improved search functionality</li><li>Fixed notification delivery issues</li><li>Enhanced mobile responsiveness</li></ul>' },
      { title: 'Version 1.5', content: '<p>A maintenance release addressing security updates and performance optimizations.</p><ul><li>Security patches and dependency updates</li><li>Reduced load times by 40%</li><li>Updated third-party integrations</li></ul>' },
      { title: 'Version 1.0 — Initial Release', content: '<p>Our first public release brings you the core platform with essential features to get started.</p><ul><li>User authentication and account management</li><li>Basic content management system</li><li>API access with documentation</li><li>Standard reporting tools</li></ul>' },
    ],
    seo: { metaTitle: 'Release Notes', metaDescription: 'Stay up to date with the latest features, improvements, and bug fixes in our release notes.', slug: 'release-notes' },
  },
  landing: {
    sections: [
      { title: 'Welcome to the Future', content: '<p class="hero-text">Discover a platform designed to accelerate your growth, streamline your workflow, and unlock new possibilities. Start your journey today.</p><div class="cta-group"><a href="#" class="cta-primary">Get Started Free</a><a href="#" class="cta-secondary">Learn More</a></div>' },
      { title: 'Key Features', content: '<div class="features-grid"><div class="feature-card"><h4>🚀 Lightning Fast</h4><p>Optimized for speed and performance out of the box.</p></div><div class="feature-card"><h4>🔒 Enterprise Security</h4><p>Bank-grade encryption and compliance standards.</p></div><div class="feature-card"><h4>🎨 Beautiful Design</h4><p>Modern, intuitive interface that your team will love.</p></div><div class="feature-card"><h4>🔌 Seamless Integration</h4><p>Connects with all your favorite tools and services.</p></div></div>' },
      { title: 'What Our Customers Say', content: '<div class="testimonials"><blockquote><p>"This platform transformed how our team collaborates. The results have been remarkable."</p><cite>— Sarah Johnson, CEO at TechCorp</cite></blockquote><blockquote><p>"The best investment we made this year. Our productivity increased by 60%."</p><cite>— Mark Chen, CTO at InnovateCo</cite></blockquote></div>' },
      { title: 'Pricing Plans', content: '<div class="pricing-grid"><div class="pricing-card"><h3>Starter</h3><p class="price">$19<span>/mo</span></p><ul><li>Up to 5 users</li><li>Basic analytics</li><li>Email support</li></ul><a href="#" class="cta-primary">Get Started</a></div><div class="pricing-card featured"><h3>Professional</h3><p class="price">$49<span>/mo</span></p><ul><li>Up to 20 users</li><li>Advanced analytics</li><li>Priority support</li></ul><a href="#" class="cta-primary">Get Started</a></div><div class="pricing-card"><h3>Enterprise</h3><p class="price">$99<span>/mo</span></p><ul><li>Unlimited users</li><li>Custom analytics</li><li>24/7 dedicated support</li></ul><a href="#" class="cta-primary">Contact Sales</a></div></div>' },
      { title: 'Ready to Get Started?', content: '<p>Join thousands of satisfied customers and take your business to the next level. No credit card required.</p><div class="cta-group"><a href="#" class="cta-primary">Start Your Free Trial</a></div>' },
    ],
    seo: { metaTitle: 'Welcome — Your Platform for Success', metaDescription: 'Discover our powerful platform. Features, testimonials, and pricing. Get started today.', slug: 'landing' },
  },
  faq: {
    sections: [
      { title: 'Getting Started', content: '<div class="faq-list"><details><summary>How do I create an account?</summary><p>Click the "Sign Up" button in the top right corner and follow the registration process. You will need to provide your email address and create a password.</p></details><details><summary>Is there a free trial available?</summary><p>Yes, we offer a 14-day free trial with full access to all features. No credit card is required.</p></details><details><summary>Can I change my plan later?</summary><p>Absolutely. You can upgrade or downgrade your plan at any time. Changes take effect immediately.</p></details></div>' },
      { title: 'Account & Billing', content: '<div class="faq-list"><details><summary>How do I update my billing information?</summary><p>Go to Settings > Billing to update your payment method, view invoices, and manage your subscription.</p></details><details><summary>What payment methods do you accept?</summary><p>We accept all major credit cards, PayPal, and bank transfers for annual plans.</p></details><details><summary>Can I get a refund?</summary><p>We offer a 30-day money-back guarantee on all plans. Contact our support team to process a refund.</p></details></div>' },
      { title: 'Technical Support', content: '<div class="faq-list"><details><summary>How do I contact support?</summary><p>You can reach us via email at support@example.com, through the in-app chat, or by submitting a ticket from your dashboard.</p></details><details><summary>What are your support hours?</summary><p>Our support team is available 24/7 for enterprise customers. Standard plans receive support from 9 AM to 9 PM EST, Monday through Friday.</p></details></div>' },
    ],
    seo: { metaTitle: 'Frequently Asked Questions', metaDescription: 'Find answers to common questions about our platform, billing, and support.', slug: 'faq' },
  },
  custom: {
    sections: [
      { title: 'Section 1', content: '<p>Start editing your custom page content here. Add text, images, and more to create the perfect page for your needs.</p>' },
      { title: 'Section 2', content: '<p>Organize your content into sections to create a clear and engaging reading experience for your audience.</p>' },
    ],
    seo: { metaTitle: '', metaDescription: '', slug: '' },
  },
};

interface CustomPageBuilderProps {
  editId?: string | null;
  onClose: () => void;
}

let sectionCounter = 0;

export function CustomPageBuilder({ editId, onClose }: CustomPageBuilderProps) {
  const { addComponent, updateComponent, closeBuilderEdit } = useSharedComponents();
  const editingId = editId ?? null;
  const isEditMode = editingId !== null && editingId !== '';
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const handleClose = () => {
    if (isEditMode) closeBuilderEdit();
    onClose();
  };

  useEffect(() => {
    if (!isEditMode || !editingId) return;
    let cancelled = false;
    setEditLoading(true);
    setEditError(null);
    sharedComponentsService.get(editingId).then(
      (res) => {
        if (cancelled) return;
        const raw = res as unknown as Record<string, unknown>;
        const row = (typeof raw.component_id === 'string'
          ? raw
          : (raw.data as Record<string, unknown> | undefined)) ?? {};
        setPageName(String(row.name ?? ''));
        const schema = (row.props_schema ?? {}) as Record<string, unknown>;
        const seo = (schema.seo ?? {}) as Record<string, unknown>;
        if (typeof schema.pageType === 'string' && schema.pageType) setPageType(schema.pageType);
        setSeoMetaTitle(typeof seo.metaTitle === 'string' ? seo.metaTitle : '');
        setSeoMetaDescription(typeof seo.metaDescription === 'string' ? seo.metaDescription : '');
        if (Array.isArray(seo.metaKeywords)) setSeoMetaKeywords(seo.metaKeywords.map(String));
        if (typeof seo.slug === 'string') setSeoSlug(seo.slug);
        const savedSections = Array.isArray(schema.sections) ? schema.sections as Record<string, unknown>[] : null;
        if (savedSections && savedSections.length > 0) {
          setSections(savedSections.map((s, i) => ({
            id: `section-${Date.now()}-${i}`,
            title: String(s.title ?? `Section ${i + 1}`),
            content: String(s.content ?? ''),
            expanded: false,
            kind: (s.kind === 'ref' ? 'ref' : 'html') as 'html' | 'ref',
            refType: (typeof s.refType === 'string' ? s.refType : 'snippet') as PageSection['refType'],
            refSlug: String(s.refSlug ?? ''),
          })));
        } else {
          setSections([{
            id: `section-${Date.now()}-0`,
            title: 'Content',
            content: String(row.content_html ?? ''),
            expanded: true,
            kind: 'html' as const,
            refType: 'snippet' as const,
            refSlug: '',
          }]);
        }
        setEditLoading(false);
      },
      (e) => {
        if (cancelled) return;
        setEditError(e instanceof Error ? e.message : 'Failed to load page');
        setEditLoading(false);
      }
    );
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

  const [pageName, setPageName] = useState('');
  const [pageType, setPageType] = useState<string | null>(null);
  const [sections, setSections] = useState<PageSection[]>([]);
  const [seoExpanded, setSeoExpanded] = useState(false);
  const [seoMetaTitle, setSeoMetaTitle] = useState('');
  const [seoMetaDescription, setSeoMetaDescription] = useState('');
  const [seoMetaKeywords, setSeoMetaKeywords] = useState<string[]>([]);
  const [seoSlug, setSeoSlug] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [selectedTab, setSelectedTab] = useState<'edit' | 'preview'>('edit');
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  // Resolve-preview state (preview resolves via service.resolve).
  const [resolvedHtml, setResolvedHtml] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  // Published-component picker state (one shared search box per section row).
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Record<string, any>[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchForSectionId, setSearchForSectionId] = useState<string | null>(null);

  const handleSelectType = (id: string) => {
    setPageType(id);
    const template = PAGE_TEMPLATES[id];
    if (template) {
      const newSections = template.sections.map((s, i) => ({
        id: `section-${Date.now()}-${i}`,
        title: s.title,
        content: s.content,
        expanded: true,
        kind: 'html' as const,
        refType: 'snippet' as const,
        refSlug: '',
      }));
      setSections(newSections);
      setSeoMetaTitle(template.seo.metaTitle);
      setSeoMetaDescription(template.seo.metaDescription);
      setSeoSlug(template.seo.slug);
      if (!pageName) {
        setPageName(PAGE_TYPES.find(p => p.id === id)?.label || '');
      }
    }
  };

  const addSection = () => {
    const newSection: PageSection = {
      id: `section-${Date.now()}-${sectionCounter++}`,
      title: `Section ${sections.length + 1}`,
      content: '<p>New section content. Edit this to add your own text, images, and more.</p>',
      expanded: true,
      kind: 'ref',
      refType: 'snippet',
      refSlug: '',
    };
    setSections([...sections, newSection]);
  };

  const removeSection = (id: string) => {
    setSections(sections.filter(s => s.id !== id));
  };

  const moveSection = (id: string, direction: 'up' | 'down') => {
    const idx = sections.findIndex(s => s.id === id);
    if (idx === -1) return;
    if (direction === 'up' && idx === 0) return;
    if (direction === 'down' && idx === sections.length - 1) return;
    const newSections = [...sections];
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    [newSections[idx], newSections[swapIdx]] = [newSections[swapIdx], newSections[idx]];
    setSections(newSections);
  };

  const updateSection = (id: string, updates: Partial<PageSection>) => {
    setSections(sections.map(s => s.id === id ? { ...s, ...updates } : s));
  };

  const toggleSectionExpanded = (id: string) => {
    setSections(sections.map(s => s.id === id ? { ...s, expanded: !s.expanded } : s));
  };

  const handleAddKeyword = () => {
    const kw = tagInput.trim().toLowerCase();
    if (kw && !seoMetaKeywords.includes(kw)) {
      setSeoMetaKeywords([...seoMetaKeywords, kw]);
      setTagInput('');
    }
  };

  const handleRemoveKeyword = (kw: string) => {
    setSeoMetaKeywords(seoMetaKeywords.filter(k => k !== kw));
  };

  const generateSlug = (name: string) => {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  };

  const handlePageNameChange = (name: string) => {
    setPageName(name);
    if (!seoSlug || seoSlug === generateSlug(pageName)) {
      setSeoSlug(generateSlug(name));
    }
  };

  const buildRefs = () =>
    sections
      .filter(s => s.kind === 'ref' && s.refSlug.trim().length > 0)
      .map(s => ({ type: s.refType, slug: s.refSlug.trim() }));

  const buildSeoSchema = () => ({
    seo: {
      metaTitle: seoMetaTitle,
      metaDescription: seoMetaDescription,
      metaKeywords: seoMetaKeywords,
      slug: seoSlug,
      pageType: pageType || 'custom',
    },
    // Sections snapshot so edit mode restores the exact composer state
    // (ref rows cannot be reconstructed from composed HTML alone).
    sections: sections.map((s) => ({
      title: s.title,
      content: s.content,
      kind: s.kind,
      refType: s.refType,
      refSlug: s.refSlug,
    })),
  });

  const buildPageContent = () => {
    // User strings (titles, page name) are escaped; free-HTML section content
    // travels as-is (backend sanitize-html + DOMPurify at preview). Ref rows
    // persist as resolve placeholders so the saved HTML stays meaningful.
    const sectionHtml = sections.map(s => `
      <section class="page-section">
        <h2>${escapeHtml(s.title)}</h2>
        <div class="section-content">${s.kind === 'ref' ? refToPlaceholder(s.refType, s.refSlug) : s.content}</div>
      </section>
    `).join('');

    return `<div class="custom-page">
      <div class="page-hero">
        <h1>${escapeHtml(pageName || 'Untitled Page')}</h1>
      </div>
      <div class="page-sections">${sectionHtml}</div>
    </div>`;
  };

  /** Resolve source for the live preview: free HTML + ref placeholders. */
  const buildResolveSource = () =>
    sections
      .map(s => (s.kind === 'ref' ? refToPlaceholder(s.refType, s.refSlug) : s.content))
      .filter(Boolean)
      .join('\n');

  const buildCreatePayload = () => {
    const { productId, userId } = getSharedContextIds();
    return {
      productId,
      userId,
      createdBy: userId,
      type: 'custom-page' as const,
      name: (pageName.trim() || 'Untitled Custom Page').slice(0, 50),
      category: 'custom',
      language: 'html',
      editorMode: 'basic' as const,
      contentHtml: buildPageContent(),
      propsSchema: buildSeoSchema(),
      refs: buildRefs(),
      tags: [pageType || 'custom', ...seoMetaKeywords.map(k => k.toLowerCase().replace(/\s+/g, '-'))],
    };
  };

  const handleSaveDraft = async () => {
    if (!pageName.trim() || saving) return;
    setSaving(true);
    setApiError(null);
    try {
      const row = await sharedComponentsService.create(buildCreatePayload());
      addComponent(mapApiToComponent(row));
      onClose();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to save draft');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!canPublish || saving) return;
    setSaving(true);
    setApiError(null);
    try {
      const { userId } = getSharedContextIds();
      const row = await sharedComponentsService.create(buildCreatePayload());
      const createdId = String((row as Record<string, unknown>).component_id ?? (row as Record<string, unknown>).id);
      // Backend publish returns {success:true}, NOT a row — re-fetch for the row.
      await sharedComponentsService.publish(createdId, userId);
      const full = await sharedComponentsService.get(createdId);
      addComponent(mapApiToComponent(full));
      onClose();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to publish page');
    } finally {
      setSaving(false);
    }
  };

  const canPublish = pageName.trim().length > 0 && pageType !== null && !saving && !editLoading && !editError;

  const buildUpdatePayload = () => {
    const { userId } = getSharedContextIds();
    return {
      contentHtml: buildPageContent(),
      propsSchema: buildSeoSchema(),
      refs: buildRefs(),
      tags: [pageType || 'custom', ...seoMetaKeywords.map(k => k.toLowerCase().replace(/\s+/g, '-'))],
      userId,
    };
  };

  const applyRefetchedRow = (full: Record<string, any>) => {
    const raw = full as unknown as Record<string, unknown>;
    const row = (typeof raw.component_id === 'string'
      ? raw
      : (raw.data as Record<string, unknown> | undefined)) ?? {};
    updateComponent(mapApiToComponent(row as Record<string, any>));
  };

  const handleSaveEdit = async () => {
    if (!isEditMode || !editingId || !pageName.trim() || saving) return;
    setSaving(true);
    setApiError(null);
    try {
      await sharedComponentsService.update(editingId, buildUpdatePayload());
      const full = await sharedComponentsService.get(editingId);
      applyRefetchedRow(full);
      handleClose();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to save page');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishEdit = async () => {
    if (!isEditMode || !editingId || !canPublish) return;
    setSaving(true);
    setApiError(null);
    try {
      const { userId } = getSharedContextIds();
      await sharedComponentsService.update(editingId, buildUpdatePayload());
      await sharedComponentsService.publish(editingId, userId);
      const full = await sharedComponentsService.get(editingId);
      applyRefetchedRow(full);
      handleClose();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Failed to publish page');
    } finally {
      setSaving(false);
    }
  };

  const selectedTypeConfig = PAGE_TYPES.find(p => p.id === pageType);

  // Live resolve preview: whenever the preview tab is active, resolve the
  // composed placeholders server-side (published-only) and sanitize.
  const resolveSource = buildResolveSource();
  useEffect(() => {
    if (selectedTab !== 'preview') return;
    if (!resolveSource) {
      setResolvedHtml('');
      return;
    }
    let cancelled = false;
    setResolving(true);
    setResolveError(null);
    const { productId } = getSharedContextIds();
    sharedComponentsService
      .resolve(resolveSource, productId)
      .then(html => {
        if (!cancelled) setResolvedHtml(DOMPurify.sanitize(html));
      })
      .catch(e => {
        if (!cancelled) {
          setResolveError(e instanceof Error ? e.message : 'Failed to resolve preview');
          setResolvedHtml(DOMPurify.sanitize(buildPageContent()));
        }
      })
      .finally(() => {
        if (!cancelled) setResolving(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTab, resolveSource]);

  const handleSearchPublished = async (sectionId: string, refType: PageSection['refType']) => {
    setSearchForSectionId(sectionId);
    setSearching(true);
    try {
      const { productId } = getSharedContextIds();
      // Backend refs enum uses template/snippet/variable/glossary/custom-page/
      // custom-component; the list filter takes the DB type verbatim.
      const dbType = refType;
      const res = await sharedComponentsService.list({
        productId,
        type: dbType,
        status: 'published',
        ...(searchQuery.trim() ? { search: searchQuery.trim() } : {}),
        page: 1,
        limit: 10,
      });
      setSearchResults(res.items ?? []);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const renderedPreview = useMemo(() => {
    if (sections.length === 0) {
      return '<p style="color: #888; text-align: center; padding: 40px 0;">Add sections to see the page preview.</p>';
    }
    // Sanitize: free-HTML section content is user-controlled, so BOTH preview
    // paths (resolved + this local fallback) must be DOMPurified before inject.
    return DOMPurify.sanitize(buildPageContent());
  }, [sections, pageName]);

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={handleClose} />

      <div className="relative w-full h-full bg-[var(--db-bg)] db-fade-in flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--db-border)] bg-[var(--db-surface)]">
          <div className="flex items-center gap-4">
            <button onClick={handleClose} className="p-1.5 rounded-md hover:bg-[var(--db-surface2)] text-[var(--db-text2)]">
              <X size={18} />
            </button>
            <div className="h-6 w-px bg-[var(--db-border)]" />
            <h2 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>{isEditMode ? 'Edit Custom Page' : 'Custom Page Builder'}</h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 bg-[var(--db-surface2)] rounded-lg p-1 border border-[var(--db-border)]">
              <button
                onClick={() => setSelectedTab('edit')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  selectedTab === 'edit'
                    ? 'bg-[var(--db-accent)] text-[var(--db-bg)] shadow-sm'
                    : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface3)]'
                }`}
              >
                <Edit3 size={14} />
                Edit
              </button>
              <button
                onClick={() => setSelectedTab('preview')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  selectedTab === 'preview'
                    ? 'bg-[var(--db-accent)] text-[var(--db-bg)] shadow-sm'
                    : 'text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface3)]'
                }`}
              >
                <Eye size={14} />
                Preview
              </button>
            </div>
            <div className="h-6 w-px bg-[var(--db-border)]" />
            <button onClick={isEditMode ? handleSaveEdit : handleSaveDraft} disabled={!pageName.trim() || saving} className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--db-border)] text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all disabled:opacity-40 disabled:cursor-not-allowed">
              <Save size={14} />
              {saving ? 'Saving…' : isEditMode ? 'Save Changes' : 'Save as Draft'}
            </button>
            <button
              onClick={isEditMode ? handlePublishEdit : handlePublish}
              disabled={!canPublish}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ backgroundColor: 'var(--db-accent)', color: 'var(--db-bg)' }}
            >
              <Send size={14} />
              Publish
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {apiError && (
            <div className="max-w-7xl mx-auto mb-4">
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{apiError}</p>
            </div>
          )}
          <div className="max-w-7xl mx-auto grid grid-cols-2 gap-8">
            <div className="space-y-6">
              <div>
                <h3 className="font-bold text-lg mb-1" style={{ fontFamily: 'Sora' }}>Page Details</h3>
                <p className="text-sm text-[var(--db-text2)]">Set up your custom page content and structure.</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                  Page Name *
                </label>
                <input
                  type="text"
                  value={pageName}
                  onChange={e => handlePageNameChange(e.target.value)}
                  placeholder="e.g., About Us, Contact, Privacy Policy..."
                  disabled={isEditMode}
                  title={isEditMode ? 'Name/slug is immutable after creation' : undefined}
                  className="w-full px-4 py-2.5 rounded-lg bg-[var(--db-surface2)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                  Page Type
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {PAGE_TYPES.map(pt => {
                    const isSelected = pageType === pt.id;
                    return (
                      <button
                        key={pt.id}
                        disabled={isEditMode}
                        title={isEditMode ? 'Page type is immutable after creation' : undefined}
                        onClick={() => handleSelectType(pt.id)}
                        className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border text-center transition-all ${
                          isSelected
                            ? 'border-[var(--db-accent)] bg-[var(--db-accent)]/10'
                            : 'border-[var(--db-border)] bg-[var(--db-surface2)] hover:border-[var(--db-accent)]/30 hover:bg-[var(--db-surface3)]'
                        }`}
                      >
                        <span className="text-xl">{pt.icon}</span>
                        <span className={`text-[11px] font-semibold leading-tight ${isSelected ? 'text-[var(--db-accent)]' : 'text-[var(--db-text2)]'}`}>
                          {pt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {selectedTypeConfig && (
                  <p className="text-xs text-[var(--db-text2)] mt-2">{selectedTypeConfig.description}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider">
                    Sections
                  </label>
                  <span className="text-xs text-[var(--db-text3)]">{sections.length} section{sections.length !== 1 ? 's' : ''}</span>
                </div>
                <div className="space-y-2">
                  {sections.map((section, idx) => (
                    <div key={section.id} className="rounded-xl border border-[var(--db-border)] bg-[var(--db-surface2)] overflow-hidden">
                      <div className="flex items-center gap-2 px-3 py-2">
                        <button
                          onClick={() => moveSection(section.id, 'up')}
                          disabled={idx === 0}
                          className="p-0.5 rounded text-[var(--db-text3)] hover:text-[var(--db-text2)] disabled:opacity-20 disabled:cursor-not-allowed"
                        >
                          <ChevronUp size={14} />
                        </button>
                        <button
                          onClick={() => moveSection(section.id, 'down')}
                          disabled={idx === sections.length - 1}
                          className="p-0.5 rounded text-[var(--db-text3)] hover:text-[var(--db-text2)] disabled:opacity-20 disabled:cursor-not-allowed"
                        >
                          <ChevronDown size={14} />
                        </button>
                        <button
                          onClick={() => toggleSectionExpanded(section.id)}
                          className={`flex-1 flex items-center gap-2 text-left transition-transform ${section.expanded ? '' : ''}`}
                        >
                          <ChevronRight size={14} className={`transition-transform ${section.expanded ? 'rotate-90' : ''} text-[var(--db-text3)]`} />
                          <span className="text-sm font-medium text-[var(--db-text)]">{section.title}</span>
                        </button>
                        <button
                          onClick={() => removeSection(section.id)}
                          className="p-1 rounded text-[var(--db-text3)] hover:text-[var(--db-red)] hover:bg-[var(--db-surface3)] transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      {section.expanded && (
                        <div className="px-3 pb-3 space-y-2 border-t border-[var(--db-border)] pt-2">
                          <input
                            type="text"
                            value={section.title}
                            onChange={e => updateSection(section.id, { title: e.target.value })}
                            placeholder="Section title..."
                            className="w-full px-3 py-1.5 rounded-lg bg-[var(--db-surface)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                          />
                          <div className="flex items-center gap-1 rounded-lg bg-[var(--db-surface)] border border-[var(--db-border)] p-0.5">
                            <button
                              onClick={() => updateSection(section.id, { kind: 'ref' })}
                              className={`flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-all ${
                                section.kind === 'ref'
                                  ? 'bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                                  : 'text-[var(--db-text3)] hover:text-[var(--db-text2)]'
                              }`}
                            >
                              <Link2 size={11} />
                              Reference
                            </button>
                            <button
                              onClick={() => updateSection(section.id, { kind: 'html' })}
                              className={`flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-all ${
                                section.kind === 'html'
                                  ? 'bg-[var(--db-accent)]/10 text-[var(--db-accent)]'
                                  : 'text-[var(--db-text3)] hover:text-[var(--db-text2)]'
                              }`}
                            >
                              <Code2 size={11} />
                              Free HTML
                            </button>
                          </div>
                          {section.kind === 'ref' ? (
                            <div className="space-y-2">
                              <div className="grid grid-cols-2 gap-2">
                                <select
                                  value={section.refType}
                                  onChange={e => updateSection(section.id, { refType: e.target.value as PageSection['refType'], refSlug: '' })}
                                  className="px-3 py-1.5 rounded-lg bg-[var(--db-surface)] border border-[var(--db-border)] text-xs text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50"
                                >
                                  {REF_TYPES.map(rt => (
                                    <option key={rt.value} value={rt.value}>{rt.label}</option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={section.refSlug}
                                  onChange={e => updateSection(section.id, { refSlug: e.target.value })}
                                  placeholder="slug, e.g. deprecation-warning"
                                  className="px-3 py-1.5 rounded-lg bg-[var(--db-surface)] border border-[var(--db-border)] text-xs font-mono text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                                  spellCheck={false}
                                />
                              </div>
                              <div className="flex items-center gap-2">
                                <div className="relative flex-1">
                                  <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--db-text3)]" />
                                  <input
                                    type="text"
                                    value={searchForSectionId === section.id ? searchQuery : ''}
                                    onChange={e => { setSearchForSectionId(section.id); setSearchQuery(e.target.value); }}
                                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleSearchPublished(section.id, section.refType); } }}
                                    placeholder={`Search published ${section.refType}s...`}
                                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[var(--db-surface)] border border-[var(--db-border)] text-xs text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                                  />
                                </div>
                                <button
                                  onClick={() => handleSearchPublished(section.id, section.refType)}
                                  disabled={searching && searchForSectionId === section.id}
                                  className="px-3 py-1.5 rounded-lg border border-[var(--db-border)] text-[11px] font-medium text-[var(--db-text2)] hover:text-[var(--db-text)] transition-all disabled:opacity-40"
                                >
                                  {searching && searchForSectionId === section.id ? 'Searching…' : 'Search'}
                                </button>
                              </div>
                              {searchForSectionId === section.id && searchResults.length > 0 && (
                                <div className="rounded-lg border border-[var(--db-border)] bg-[var(--db-surface)] divide-y divide-[var(--db-border)] max-h-32 overflow-y-auto">
                                  {searchResults.map(r => (
                                    <button
                                      key={String(r.component_id ?? r.slug)}
                                      onClick={() => { updateSection(section.id, { refSlug: String(r.slug ?? '') }); setSearchResults([]); }}
                                      className="w-full flex items-center justify-between px-3 py-1.5 text-left hover:bg-[var(--db-surface2)] transition-colors"
                                    >
                                      <span className="text-xs font-mono text-[var(--db-text)]">{String(r.slug ?? r.name)}</span>
                                      <span className="text-[10px] text-[var(--db-text3)] truncate max-w-[140px]">{String(r.name ?? '')}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                              {section.refSlug.trim() && (
                                <p className="text-[10px] font-mono text-[var(--db-text3)]">
                                  → {refToPlaceholder(section.refType, section.refSlug)}
                                </p>
                              )}
                            </div>
                          ) : (
                            <textarea
                              value={section.content}
                              onChange={e => updateSection(section.id, { content: e.target.value })}
                              placeholder="Enter HTML content for this section..."
                              rows={4}
                              className="w-full px-3 py-1.5 rounded-lg bg-[var(--db-surface)] border border-[var(--db-border)] text-sm font-mono text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] resize-none"
                              spellCheck={false}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                  {sections.length === 0 && (
                    <div className="text-center py-8 rounded-xl border border-dashed border-[var(--db-border)] bg-[var(--db-surface2)]">
                      <p className="text-sm text-[var(--db-text3)] mb-3">No sections yet. Add your first section to get started.</p>
                      <button
                        onClick={addSection}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--db-border)] text-xs font-medium text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface3)] transition-all"
                      >
                        <Plus size={14} />
                        Add Section
                      </button>
                    </div>
                  )}
                  {sections.length > 0 && (
                    <button
                      onClick={addSection}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-dashed border-[var(--db-border)] text-xs font-medium text-[var(--db-text2)] hover:text-[var(--db-text)] hover:border-[var(--db-accent)]/30 hover:bg-[var(--db-surface2)] transition-all"
                    >
                      <Plus size={14} />
                      Add Section
                    </button>
                  )}
                </div>
              </div>

              <div>
                <button
                  onClick={() => setSeoExpanded(!seoExpanded)}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-[var(--db-border)] bg-[var(--db-surface2)] hover:bg-[var(--db-surface3)] transition-all"
                >
                  <div className="flex items-center gap-2">
                    <Settings size={14} className="text-[var(--db-text2)]" />
                    <span className="text-sm font-medium">SEO Settings</span>
                  </div>
                  <ChevronRight size={14} className={`text-[var(--db-text3)] transition-transform ${seoExpanded ? 'rotate-90' : ''}`} />
                </button>
                {seoExpanded && (
                  <div className="mt-2 p-4 rounded-xl border border-[var(--db-border)] bg-[var(--db-surface2)] space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                        Meta Title
                      </label>
                      <input
                        type="text"
                        value={seoMetaTitle}
                        onChange={e => setSeoMetaTitle(e.target.value)}
                        placeholder="SEO title for this page..."
                        className="w-full px-4 py-2 rounded-lg bg-[var(--db-surface)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                        Meta Description
                      </label>
                      <textarea
                        value={seoMetaDescription}
                        onChange={e => setSeoMetaDescription(e.target.value)}
                        placeholder="Brief description for search engines..."
                        rows={2}
                        className="w-full px-4 py-2 rounded-lg bg-[var(--db-surface)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)] resize-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                        Meta Keywords
                      </label>
                      <div className="flex items-center gap-2 mb-2">
                        <input
                          type="text"
                          value={tagInput}
                          onChange={e => setTagInput(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddKeyword(); } }}
                          placeholder="Add a keyword and press Enter..."
                          className="flex-1 px-4 py-2 rounded-lg bg-[var(--db-surface)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                        />
                        <button
                          onClick={handleAddKeyword}
                          className="p-2 rounded-lg bg-[var(--db-surface)] border border-[var(--db-border)] text-[var(--db-text2)] hover:text-[var(--db-text)] transition-colors"
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                      {seoMetaKeywords.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {seoMetaKeywords.map(kw => (
                            <span
                              key={kw}
                              className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-full border border-[var(--db-border2)] text-[var(--db-text2)]"
                            >
                              <Tag size={10} />
                              {kw}
                              <button onClick={() => handleRemoveKeyword(kw)} className="hover:text-[var(--db-text)]">
                                <X size={10} />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--db-text2)] uppercase tracking-wider mb-1.5">
                        Slug / URL Path
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[var(--db-text3)]">/</span>
                        <input
                          type="text"
                          value={seoSlug}
                          onChange={e => setSeoSlug(e.target.value)}
                          placeholder="page-url-path"
                          className="flex-1 px-4 py-2 rounded-lg bg-[var(--db-surface)] border border-[var(--db-border)] text-sm text-[var(--db-text)] focus:outline-none focus:border-[var(--db-accent)]/50 placeholder:text-[var(--db-text3)]"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-lg" style={{ fontFamily: 'Sora' }}>Page Preview</h3>
                <div className="flex items-center gap-1 bg-[var(--db-surface2)] rounded-lg p-0.5 border border-[var(--db-border)]">
                  {['desktop', 'tablet', 'mobile'].map(d => (
                    <button
                      key={d}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-medium transition-all capitalize ${
                        d === 'desktop'
                          ? 'bg-[var(--db-accent)] text-[var(--db-bg)] shadow-sm'
                          : 'text-[var(--db-text2)] hover:text-[var(--db-text)]'
                      }`}
                    >
                      {d === 'desktop' ? '🖥' : d === 'tablet' ? '📱' : '📲'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--db-border)] overflow-hidden bg-white shadow-lg min-h-[500px]">
                <div className="flex items-center gap-2 px-4 py-2 bg-gray-50 border-b border-gray-200">
                  <div className="flex gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-red-400" />
                    <span className="w-3 h-3 rounded-full bg-yellow-400" />
                    <span className="w-3 h-3 rounded-full bg-green-400" />
                  </div>
                  <div className="flex-1 max-w-md mx-auto">
                    <div className="bg-white rounded px-3 py-1 text-[11px] text-gray-400 text-center border border-gray-200 truncate">
                      {seoSlug ? `example.com/${seoSlug}` : 'example.com/page-preview'}
                    </div>
                  </div>
                </div>
                <div className="p-8 max-w-3xl mx-auto">
                  {selectedTab === 'preview' ? (
                    resolving ? (
                      <p className="text-sm text-gray-400 text-center py-12">Resolving references…</p>
                    ) : (
                      <>
                        {resolveError && (
                          <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">
                            Resolve failed ({resolveError}) — showing local fallback.
                          </p>
                        )}
                        <div
                          className="prose prose-sm max-w-none"
                          dangerouslySetInnerHTML={{ __html: resolvedHtml || renderedPreview }}
                        />
                      </>
                    )
                  ) : (
                    <div className="text-center py-12">
                      <Eye size={32} className="mx-auto text-gray-300 mb-3" />
                      <p className="text-sm text-gray-400">Switch to Preview tab to see the rendered page.</p>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-[var(--db-border)] bg-[var(--db-surface2)] text-xs text-[var(--db-text2)]">
                <span className={`w-2 h-2 rounded-full ${canPublish ? 'bg-[var(--db-green)]' : 'bg-[var(--db-yellow)]'}`} />
                {canPublish ? 'Ready to publish' : 'Add a page name and select a type to publish'}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-t border-[var(--db-border)] bg-[var(--db-surface)]">
          <button
            onClick={handleClose}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] hover:bg-[var(--db-surface2)] transition-all"
          >
            Cancel
          </button>
          <div className="flex items-center gap-3">
            <button
              onClick={isEditMode ? handleSaveEdit : handleSaveDraft}
              disabled={!pageName.trim() || saving}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--db-border)] text-sm text-[var(--db-text2)] hover:text-[var(--db-text)] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Save size={14} />
              {saving ? 'Saving…' : isEditMode ? 'Save Changes' : 'Save as Draft'}
            </button>
            <button
              onClick={isEditMode ? handlePublishEdit : handlePublish}
              disabled={!canPublish}
              className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ backgroundColor: 'var(--db-accent)', color: 'var(--db-bg)' }}
            >
              <Send size={14} />
              Publish
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}