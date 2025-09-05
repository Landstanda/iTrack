import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Folder, Plus, Image as ImageIcon, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { imageApi } from "@/api/imageApi";
import type { FolderMetadata } from "@/types/imageTypes";

interface FolderSelectorProps {
  selectedFolder: string | null;
  onFolderSelect: (folder: string) => void;
  onImagesLoaded: (images: any[]) => void;
  className?: string;
}

export const FolderSelector = ({
  selectedFolder,
  onFolderSelect,
  onImagesLoaded,
  className
}: FolderSelectorProps) => {
  const [folders, setFolders] = useState<FolderMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [newFolderName, setNewFolderName] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    loadFolders();
  }, []);

  const loadFolders = async () => {
    try {
      setLoading(true);
      const folderList = await imageApi.getFolders();
      setFolders(folderList);

      // Auto-select first folder if none selected yet
      if (!selectedFolder && folderList.length > 0) {
        await handleFolderSelect(folderList[0]);
      }
    } catch (error) {
      console.error('Failed to load folders:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFolderSelect = async (folder: FolderMetadata) => {
    onFolderSelect(folder.id);
    try {
      const { images } = await imageApi.getImagesInFolder(folder.id);
      onImagesLoaded(images);
    } catch (error) {
      console.error('Failed to load images:', error);
      onImagesLoaded([]);
    }
  };

  const createNewFolder = async () => {
    if (!newFolderName.trim()) return;

    setCreating(true);
    try {
      const name = newFolderName.trim();
      // Ensure folder exists (local index; best-effort remote)
      await imageApi.createFolder(name);
      onFolderSelect(name);
      setNewFolderName("");

      // Refresh folders list
      await loadFolders();
    } catch (error) {
      console.error('Failed to create folder:', error);
    } finally {
      setCreating(false);
    }
  };

  const formatDate = (date: Date): string => {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }).format(date);
  };

  return (
    <Card className={cn("", className)}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Folder className="w-5 h-5" />
          Image Folders
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Create New Folder */}
        <div className="space-y-2">
          <Label htmlFor="new-folder">Create New Folder</Label>
          <div className="flex gap-2">
            <Input
              id="new-folder"
              placeholder="Enter folder name"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && createNewFolder()}
              disabled={creating}
            />
            <Button
              onClick={createNewFolder}
              disabled={!newFolderName.trim() || creating}
              size="sm"
            >
              <Plus className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Folder List */}
        <div className="space-y-2">
          <Label>Folders</Label>

          {loading ? (
            <div className="text-center py-4">
              <p className="text-sm text-muted-foreground">Loading folders...</p>
            </div>
          ) : folders.length === 0 ? (
            <div className="text-center py-4">
              <Folder className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground">No folders yet</p>
              <p className="text-xs text-muted-foreground">
                Create a folder above to get started
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {folders.map((folder) => (
                <div
                  key={folder.id}
                  className={cn(
                    "p-3 border rounded-lg cursor-pointer transition-all hover:shadow-sm",
                    selectedFolder === folder.id
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/50"
                  )}
                  onClick={() => handleFolderSelect(folder)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <Folder className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">
                          {folder.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(folder.lastUsed)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Badge variant="outline" className="text-xs">
                        <ImageIcon className="w-3 h-3 mr-1" />
                        {folder.imageCount}
                      </Badge>

                      {selectedFolder === folder.id && (
                        <Badge className="bg-primary text-primary-foreground text-xs">
                          Selected
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Refresh Button */}
        <Button
          variant="outline"
          onClick={loadFolders}
          disabled={loading}
          className="w-full"
        >
          {loading ? 'Loading...' : 'Refresh Folders'}
        </Button>
      </CardContent>
    </Card>
  );
};