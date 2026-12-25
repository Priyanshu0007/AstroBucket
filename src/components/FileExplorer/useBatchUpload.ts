import { useState, useEffect } from 'react';
import type { GithubSession } from '../../App';
import type { AttachedRepo, UploadQueueItem } from './types';
import { clockTime } from '../../api/errors';
import { useRefreshBucket } from '../../api/hooks';
import { uploadBatch } from '../../api/upload';

interface UseBatchUploadProps {
  session: GithubSession;
  activeRepo: AttachedRepo | null;
  currentPath: string;
}

export function useBatchUpload({
  session,
  activeRepo,
  currentPath
}: UseBatchUploadProps) {
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [showProgressPanel, setShowProgressPanel] = useState<boolean>(false);
  const [isPanelMinimized, setIsPanelMinimized] = useState<boolean>(false);
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  const [uploading, setUploading] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);
  const refreshBucket = useRefreshBucket();

  // Elapsed time tracker for speed calculations
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined = undefined;
    const isUploading = uploadQueue.some(item => item.status === 'uploading');
    if (isUploading) {
      timer = setInterval(() => {
        setElapsedTime(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [uploadQueue]);

  const startBatchUpload = async (filesToUpload: { file: File; relativePath: string }[]) => {
    if (!activeRepo) return;
    
    setElapsedTime(0);
    setUploading(true);
    setShowProgressPanel(true);
    setIsPanelMinimized(false);

    const newItems: UploadQueueItem[] = filesToUpload.map(item => ({
      id: Math.random().toString(36).substring(2, 9),
      name: item.file.name,
      relativePath: item.relativePath,
      size: item.file.size,
      progress: 0,
      status: 'pending',
      file: item.file
    }));
    
    setUploadQueue(newItems);
    
    const creds = {
      token: session.token,
      owner: session.owner,
      repo: activeRepo.repo,
      branch: activeRepo.branch
    };
    
    await uploadBatch(
      creds,
      newItems.map(({ id, relativePath, file }) => ({
        id,
        file,
        path: currentPath ? `${currentPath}/${relativePath}` : relativePath
      })),
      {
        folder: currentPath,
        onUpdate: (id, update) => {
          setNotice(null);
          setUploadQueue(prev => prev.map(item => (item.id === id ? { ...item, ...update } : item)));
        },
        onWait: (until) => setNotice(`GitHub asked us to slow down. Carrying on at ${clockTime(until)}.`)
      }
    );

    setNotice(null);
    setUploading(false);
    await refreshBucket(creds);
  };

  return {
    uploadQueue,
    showProgressPanel,
    setShowProgressPanel,
    isPanelMinimized,
    setIsPanelMinimized,
    elapsedTime,
    uploading,
    notice,
    startBatchUpload
  };
}
