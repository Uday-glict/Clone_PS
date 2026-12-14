# Knowledge Hub Articles & Subarticles - Implementation Guide

## Overview

This document describes the production-grade article management system for the Knowledge Hub. It provides complete CRUD operations, version management, import capabilities, and a hierarchical tree structure.

## Architecture

### Services Layer

#### **knowledgeHubEnhancedService.ts**
Centralized API service with comprehensive article operations:

```typescript
// Create article/subarticle
await createArticleNode({
  userId: 'user_123',
  productId: 'prod_123',
  categoryId: 'cat_123',
  parentId: null, // null for root article, or parent article ID for subarticle
  articleName: 'My Article',
  createdBy: 'user_123'
});

// Save article content
await saveArticleContent({
  articleId: 'art_123',
  userId: 'user_123',
  productId: 'prod_123',
  articleName: 'My Article',
  contentType: 'html', // 'html' | 'markdown' | 'text'
  content: '<p>Article content</p>',
  file: pdfFile, // optional PDF/DOCX
  attachments: [file1, file2] // optional attachments
});

// Get article details
await getArticle('art_123');

// Delete article
await deleteArticle('art_123');

// Clone article
await cloneArticle('art_123', 'Cloned Article Name');

// Get tree nodes
await getRootNodes('prod_123'); // Root categories & articles
await getChildNodes('parent_123'); // Child nodes

// Version management
await createVersion('art_123', {
  versionNumber: 1,
  contentSnapshot: '<p>...</p>',
  titleSnapshot: 'Title',
  summarySnapshot: 'Summary',
  changeSummary: 'Initial draft',
  author: { id: 'u1', name: 'User', role: 'editor' }
});

await listVersions('art_123');
await getVersion('art_123', 'ver_123');
await restoreVersion('art_123', 'ver_123');
```

### Utilities

#### **mediaHandling.ts**
Media and content processing utilities:

```typescript
// File validation
validateFile(file, 'image'); // Returns { isValid, error? }
validatePdfDocxFile(file);
validateImageFile(file);
validateVideoFile(file);

// Base64 handling
fileToBase64(file); // File → Base64
base64ToBlob(base64, mimeType); // Base64 → Blob

// Inline media extraction
extractInlineMedia(html); // Extract base64 images/videos from HTML
replaceInlineMediaUrls(html, replacements); // Replace base64 with URLs

// HTML security
sanitizeHtml(html); // Remove XSS vulnerabilities

// Content processing
processContentForStorage(html, attachments);
generateSummary(html, wordCount);
htmlToPlainText(html);

// Format conversion
markdownToHtml(markdown);
htmlToMarkdown(html);

// Document conversion (requires backend support)
convertDocumentToHtml(file); // PDF/DOCX → HTML
```

#### **validationSchemas.ts**
Zod-based validation schemas:

```typescript
// Validate inputs
validateCreateArticle(data);
validateSaveContent(data);
validateCreateCategory(data);
validatePdfDocxFile(file);
validateImageFile(file);
validateVideoFile(file);
```

### Components

#### **ArticleTreeSidebar.tsx**
Hierarchical tree view with lazy loading:

```tsx
<ArticleTreeSidebar
  nodes={rootNodes}
  selectedNodeId={selectedArticleId}
  onNodeClick={handleNodeSelect}
  onCreateArticle={handleCreateArticle}
  onDeleteNode={handleDelete}
  onCloneNode={handleClone}
  expandedStates={expandedMap}
  onExpandedChange={(nodeId, isExpanded) => {}}
/>
```

Features:
- Lazy loading children on expand
- State preservation (expanded/selected)
- Context menu (edit, clone, delete)
- Keyboard navigation support
- Memoization for performance
- Cached children to prevent duplicate fetches

#### **ContentImport.tsx**
PDF/DOCX import component:

```tsx
<ContentImport
  articleId="art_123"
  onImportSuccess={(content, filename) => {}}
  onCancel={() => {}}
/>
```

Features:
- Drag & drop file upload
- File validation (type, size)
- Document parsing
- HTML preview
- Progress indication
- Error handling

#### **EnhancedArticleEditor.tsx**
Full-featured article editor:

```tsx
<EnhancedArticleEditor
  article={selectedArticle}
  versions={versionList}
  onSave={(updatedArticle) => {}}
  onDelete={() => {}}
  onBack={() => {}}
/>
```

Features:
- Multiple content modes (HTML, Markdown, Text)
- Editor/Preview toggle
- Auto-save with 5-second debounce
- Version history with restore
- Inline media support
- Real-time validation
- Content statistics (words, chars, read time)
- Manual entry or import flow

### Custom Hooks

#### **useArticles.ts**
Complete article state management:

```typescript
const {
  articles,
  selectedArticle,
  rootNodes,
  versions,
  loading,
  creating,
  saving,
  deleting,
  
  // Methods
  fetchRootNodes,
  fetchChildNodes,
  fetchArticle,
  createArticle,
  updateArticle,
  removeArticle,
  duplicateArticle
} = useArticles(userId, productId);
```

## Integration Flow

### Step 1: Load Root Articles
```typescript
const { rootNodes, fetchRootNodes } = useArticles(userId, productId);

useEffect(() => {
  fetchRootNodes();
}, [productId]);
```

### Step 2: Render Article Tree
```tsx
<ArticleTreeSidebar
  nodes={rootNodes}
  selectedNodeId={selectedArticleId}
  onNodeClick={(node) => fetchArticle(node.id)}
  onCreateArticle={(parentId) => createArticle({
    categoryId, parentId, articleName
  })}
/>
```

### Step 3: Display Selected Article
```tsx
{selectedArticle && (
  <EnhancedArticleEditor
    article={selectedArticle}
    versions={versions}
    onSave={(updated) => {
      setSelectedArticle(updated);
      fetchRootNodes(); // Refresh tree
    }}
  />
)}
```

## API Contracts

### Create Article
**Request:**
```json
POST /knowledge/articles
{
  "userId": "user_123",
  "productId": "prod_123",
  "categoryId": "cat_123",
  "parentId": null,
  "articleName": "Article Name",
  "createdBy": "user_123"
}
```

**Response:**
```json
{
  "id": "art_123",
  "categoryId": "cat_123",
  "title": "Article Name",
  "summary": "",
  "contentHtml": "",
  "contentType": "html",
  "status": "draft",
  "createdAt": "2026-05-07T...",
  "updatedAt": "2026-05-07T...",
  "authorId": "user_123"
}
```

### Save Article Content
**Request:**
```
POST /knowledge/articles/content
Content-Type: multipart/form-data

Form Data:
- articleId: "art_123"
- userId: "user_123"
- productId: "prod_123"
- articleName: "Article Name"
- contentType: "html"
- content: "<p>...</p>"
- file: (optional) PDF/DOCX
- attachments: (optional) [files]
```

**Response:**
```json
{
  "id": "art_123",
  "contentHtml": "<p>...</p>",
  "contentType": "html",
  "updatedAt": "2026-05-07T...",
  "status": "draft"
}
```

### Get Child Nodes
**Request:**
```
GET /knowledge/nodes/:parentId
```

**Response:**
```json
[
  {
    "id": "node_1",
    "type": "category",
    "name": "Subcategory",
    "parentId": "parent_123",
    "children": []
  },
  {
    "id": "art_1",
    "type": "article",
    "name": "Article",
    "parentId": "parent_123",
    "status": "draft",
    "articleName": "Article"
  }
]
```

## Error Handling

All services implement centralized error handling:

```typescript
import { handleApiError } from '@/utils/errorHandler';

try {
  await createArticleNode(payload);
} catch (error) {
  handleApiError(error); // Logs and shows toast
}
```

## Performance Optimization

### Lazy Loading
- Children only fetched when parent expands
- Cached children to prevent duplicate fetches

### Memoization
- ArticleTreeSidebar uses React.memo
- renderNode uses useCallback
- Article editor uses useMemo for stats

### Auto-Save
- 5-second debounce
- Only saves if content changed
- Auto-save counter tracks saves

### Validation
- Real-time validation in editor
- Pre-save validation
- File size/type validation

## State Management

### Global Store
```typescript
useKnowledgeHubStore()
- productId
- selectedArticleId
- selectedCategoryId
- isAutoSaving
- lastAutoSavedAt
- articleSetupMode
```

### Local Component State
- Articles, versions, UI modes
- Editor content, title, summary
- Loading, saving, deleting states
- Expanded/selected tree nodes

## Best Practices

1. **Always Validate Input**
   ```typescript
   const validation = validateCreateArticle(data);
   if (!validation.valid) {
     validation.errors?.forEach(e => toast.error(e.message));
   }
   ```

2. **Handle Errors Gracefully**
   ```typescript
   try {
     await operation();
   } catch (error) {
     handleApiError(error);
   }
   ```

3. **Provide User Feedback**
   ```typescript
   toast.success('Article created');
   toast.error('Failed to create');
   ```

4. **Sanitize HTML Content**
   ```typescript
   const cleanHtml = sanitizeHtml(userContent);
   ```

5. **Refresh Tree After Mutations**
   ```typescript
   await updateArticle(...);
   await fetchRootNodes(); // Refresh tree
   ```

## Testing Checklist

- [ ] Create root article
- [ ] Create subarticle (with parentId)
- [ ] Edit article content (HTML/Markdown/Text)
- [ ] Auto-save functionality
- [ ] Manual save and publish
- [ ] Import PDF/DOCX
- [ ] Delete article
- [ ] Clone article
- [ ] Version history and restore
- [ ] Tree expand/collapse with lazy loading
- [ ] Inline media in HTML
- [ ] Attachment uploads
- [ ] Search functionality
- [ ] Keyboard navigation
- [ ] Mobile responsiveness
- [ ] Error handling for all operations
