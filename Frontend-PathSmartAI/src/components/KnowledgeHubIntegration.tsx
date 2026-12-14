import React, { useEffect, useState } from 'react';
import { useKnowledgeHub } from '@/hooks/useKnowledgeHub.tsx';
import { toast } from 'sonner';

const KnowledgeHubIntegration: React.FC = () => {
  const { 
    loading, 
    error, 
    fetchProducts, 
    fetchRootNodes, 
    fetchChildNodes, 
    submitCategory, 
    submitArticle 
  } = useKnowledgeHub();

  const [products, setProducts] = useState<any[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [treeData, setTreeData] = useState<any[]>([]);
  const [userId] = useState('user_123'); // Example userId

  // Load products on mount
  useEffect(() => {
    const loadProducts = async () => {
      const data = await fetchProducts(userId);
      if (data && data.length > 0) {
        setProducts(data);
        setSelectedProductId(data[0].id); // Set default product
      }
    };
    loadProducts();
  }, [fetchProducts, userId]);

  // Load root nodes when product changes
  useEffect(() => {
    if (selectedProductId) {
      const loadRoot = async () => {
        const nodes = await fetchRootNodes(selectedProductId);
        setTreeData(nodes);
      };
      loadRoot();
    }
  }, [selectedProductId, fetchRootNodes]);

  const handleNodeClick = async (nodeId: string) => {
    const children = await fetchChildNodes(nodeId);
    // Logic to append children to treeData would go here
    console.log('Fetched children:', children);
  };

  const handleCreateCategory = async () => {
    const payload = {
      categoryName: 'New Category',
      productId: selectedProductId,
      userId: userId,
      createdBy: userId,
      categoryType: 'folder'
    };

    const result = await submitCategory(payload);
    if (result.success) {
      toast.success('Category created successfully');
      // Refresh tree
      const nodes = await fetchRootNodes(selectedProductId);
      setTreeData(nodes);
    } else {
      toast.error(result.error || 'Failed to create category');
    }
  };

  const handleCreateArticle = async () => {
    const payload = {
      articleName: 'New Article',
      categoryId: treeData[0]?.id || 'cat_123',
      productId: selectedProductId,
      content: '<h1>Article Content</h1>',
      contentType: 'html',
      userId: userId,
      createdBy: userId
    };

    const result = await submitArticle(payload);
    if (result.success) {
      toast.success('Article created successfully');
    } else {
      toast.error(result.error || 'Failed to create article');
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-8 bg-[#0f1115] text-white rounded-xl border border-gray-800 shadow-2xl">
      <header className="border-b border-gray-800 pb-4">
        <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
          Knowledge Hub Integration
        </h1>
        <p className="text-gray-400 text-sm">Manage your products and documentation nodes.</p>
      </header>

      {/* Product Selection */}
      <section className="space-y-4">
        <label className="block text-sm font-medium text-gray-300">Select Product</label>
        <select 
          value={selectedProductId}
          onChange={(e) => setSelectedProductId(e.target.value)}
          disabled={loading}
          className="w-full bg-[#1a1d23] border border-gray-700 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-blue-500 outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {products.map(p => (
            <option key={p.id} value={p.id}>{p.name || p.id}</option>
          ))}
        </select>
      </section>

      {/* Tree Visualization */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Knowledge Tree</h2>
        <div className="min-h-[200px] bg-[#1a1d23] border border-gray-800 rounded-lg p-4 relative">
          {loading && (
            <div className="absolute inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center rounded-lg z-10">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
            </div>
          )}
          
          {treeData.length === 0 && !loading && (
            <p className="text-center text-gray-500 mt-10">No nodes found for this product.</p>
          )}

          <ul className="space-y-2">
            {treeData.map(node => (
              <li 
                key={node.id} 
                onClick={() => handleNodeClick(node.id)}
                className="p-3 bg-[#252a33] hover:bg-[#2d333d] border border-gray-700 rounded-md cursor-pointer transition-colors flex items-center justify-between group"
              >
                <span>{node.name || node.categoryName || node.articleName}</span>
                <span className="text-xs text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
                  Click to expand
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Actions */}
      <section className="flex flex-wrap gap-4 pt-4 border-t border-gray-800">
        <button 
          onClick={handleCreateCategory}
          disabled={loading || !selectedProductId}
          className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:text-gray-400 text-white font-medium rounded-lg transition-all shadow-lg shadow-blue-900/20 active:scale-[0.98]"
        >
          {loading ? 'Processing...' : 'Create Category'}
        </button>
        <button 
          onClick={handleCreateArticle}
          disabled={loading || !selectedProductId}
          className="flex-1 px-6 py-3 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-700 disabled:text-gray-400 text-white font-medium rounded-lg transition-all shadow-lg shadow-purple-900/20 active:scale-[0.98]"
        >
          {loading ? 'Processing...' : 'Create Article'}
        </button>
      </section>

      {/* Error Visibility */}
      {error && (
        <div className="p-4 bg-red-900/20 border border-red-500/50 rounded-lg text-red-400 text-sm flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
          <svg className="w-5 h-5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
          {error}
        </div>
      )}
    </div>
  );
};

export default KnowledgeHubIntegration;
