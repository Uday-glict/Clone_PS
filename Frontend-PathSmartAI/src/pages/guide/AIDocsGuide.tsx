import React, { useState } from "react";
import { 
  Book, 
  FileText, 
  Folder, 
  Plus, 
  Search, 
  Settings, 
  MoreVertical,
  ChevronRight,
  ChevronDown,
  Save,
  Globe,
  Bold,
  Italic,
  List,
  Link as LinkIcon,
  Image as ImageIcon,
  Code
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";

// Mock Data for Sidebar
const initialCategories = [
  {
    id: "1",
    title: "Getting Started",
    expanded: true,
    articles: [
      { id: "1-1", title: "Introduction", active: true },
      { id: "1-2", title: "Installation" },
      { id: "1-3", title: "Quick Start Guide" },
    ]
  },
  {
    id: "2",
    title: "Core Concepts",
    expanded: false,
    articles: [
      { id: "2-1", title: "Architecture" },
      { id: "2-2", title: "Data Flow" },
    ]
  },
  {
    id: "3",
    title: "API Reference",
    expanded: false,
    articles: [
      { id: "3-1", title: "Authentication" },
      { id: "3-2", title: "Endpoints" },
    ]
  }
];

export const AIDocsGuide = () => {
  const [categories, setCategories] = useState(initialCategories);
  const [activeArticle, setActiveArticle] = useState(initialCategories[0].articles[0]);
  const [content, setContent] = useState("# Introduction\n\nWelcome to the documentation. This guide will help you get started quickly.");

  const toggleCategory = (id: string) => {
    setCategories(prev => prev.map(c => 
      c.id === id ? { ...c, expanded: !c.expanded } : c
    ));
  };

  const selectArticle = (article: any) => {
    setActiveArticle(article);
    // In a real app, you would fetch the content here
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden bg-background">
      {/* Left Sidebar - Knowledge Base Tree */}
      <div className="w-64 border-r flex flex-col bg-muted/10">
        <div className="p-4 border-b">
           <div className="flex items-center gap-2 font-semibold text-lg text-primary">
              <Book className="h-5 w-5" />
              <span>Docs Builder</span>
           </div>
        </div>
        
        <div className="p-2">
            <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Filter articles..." className="pl-8 h-9" />
            </div>
        </div>

        <ScrollArea className="flex-1 px-2">
            <div className="space-y-1 py-2">
                {categories.map(category => (
                    <div key={category.id}>
                        <div 
                            className="flex items-center justify-between px-2 py-1.5 text-sm font-medium hover:bg-muted/50 rounded-md cursor-pointer group"
                            onClick={() => toggleCategory(category.id)}
                        >
                            <div className="flex items-center gap-2">
                                {category.expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                                <Folder className="h-4 w-4 text-blue-500" />
                                <span>{category.title}</span>
                            </div>
                            <div className="opacity-0 group-hover:opacity-100">
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                        <Button variant="ghost" size="icon" className="h-6 w-6">
                                            <MoreVertical className="h-3 w-3" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent>
                                        <DropdownMenuItem>Add Article</DropdownMenuItem>
                                        <DropdownMenuItem>Rename</DropdownMenuItem>
                                        <DropdownMenuItem className="text-destructive">Delete</DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </div>
                        </div>
                        
                        {category.expanded && (
                            <div className="ml-6 space-y-1 mt-1 border-l pl-2">
                                {category.articles.map(article => (
                                    <div 
                                        key={article.id}
                                        className={`flex items-center justify-between px-2 py-1.5 text-sm rounded-md cursor-pointer ${
                                            activeArticle.id === article.id ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted/50"
                                        }`}
                                        onClick={() => selectArticle(article)}
                                    >
                                        <div className="flex items-center gap-2">
                                            <FileText className="h-3.5 w-3.5" />
                                            <span>{article.title}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </ScrollArea>

        <div className="p-3 border-t">
            <Button className="w-full gap-2" variant="outline">
                <Plus className="h-4 w-4" />
                New Category
            </Button>
        </div>
      </div>

      {/* Main Content - Editor */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Editor Header */}
        <div className="h-14 border-b flex items-center justify-between px-6 bg-background">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>Knowledge Base</span>
                <ChevronRight className="h-3 w-3" />
                <span>Getting Started</span>
                <ChevronRight className="h-3 w-3" />
                <span className="font-medium text-foreground">{activeArticle.title}</span>
            </div>
            
            <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-yellow-600 bg-yellow-50 border-yellow-200">Draft</Badge>
                <Separator orientation="vertical" className="h-6 mx-2" />
                <Button variant="outline" size="sm" className="gap-2">
                    <Globe className="h-4 w-4" />
                    Preview
                </Button>
                <Button size="sm" className="gap-2">
                    <Save className="h-4 w-4" />
                    Save
                </Button>
            </div>
        </div>

        {/* Editor Toolbar */}
        <div className="h-10 border-b flex items-center px-4 bg-muted/20 gap-1">
             <Button variant="ghost" size="icon" className="h-8 w-8 rounded-sm">
                <Bold className="h-4 w-4" />
             </Button>
             <Button variant="ghost" size="icon" className="h-8 w-8 rounded-sm">
                <Italic className="h-4 w-4" />
             </Button>
             <Separator orientation="vertical" className="h-6 mx-2" />
             <Button variant="ghost" size="icon" className="h-8 w-8 rounded-sm">
                <List className="h-4 w-4" />
             </Button>
             <Button variant="ghost" size="icon" className="h-8 w-8 rounded-sm">
                <LinkIcon className="h-4 w-4" />
             </Button>
             <Button variant="ghost" size="icon" className="h-8 w-8 rounded-sm">
                <ImageIcon className="h-4 w-4" />
             </Button>
             <Button variant="ghost" size="icon" className="h-8 w-8 rounded-sm">
                <Code className="h-4 w-4" />
             </Button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-auto p-8 max-w-4xl mx-auto w-full">
            <Input 
                className="text-4xl font-bold border-none shadow-none focus-visible:ring-0 px-0 h-auto py-4" 
                value={activeArticle.title}
                onChange={(e) => setActiveArticle({...activeArticle, title: e.target.value})}
            />
            <Textarea 
                className="min-h-[500px] resize-none border-none focus-visible:ring-0 px-0 text-lg leading-relaxed shadow-none"
                placeholder="Start writing your documentation..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
            />
        </div>
      </div>

      {/* Right Sidebar - Article Settings */}
      <div className="w-64 border-l bg-muted/10 p-4 hidden xl:block">
        <h3 className="font-medium mb-4 flex items-center gap-2">
            <Settings className="h-4 w-4" />
            Article Settings
        </h3>
        
        <div className="space-y-4">
            <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">Slug</label>
                <Input value="introduction" className="h-8 text-sm" />
            </div>
            
            <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">Tags</label>
                <Input placeholder="Add tags..." className="h-8 text-sm" />
            </div>

            <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">SEO Title</label>
                <Input placeholder="Meta title" className="h-8 text-sm" />
            </div>
            
             <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">SEO Description</label>
                <Textarea placeholder="Meta description" className="h-20 text-sm resize-none" />
            </div>
        </div>
      </div>
    </div>
  );
};
