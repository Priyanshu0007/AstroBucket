import type { GithubCredentials } from '../api/types';
import type { BucketFile } from '../data/files';
import { useThumb } from '../data/thumbnails';
import { Icon } from './Icon';

/** The image itself, or a tile in the colour of its kind. */
export function Picture({ creds, file }: { creds: GithubCredentials; file: Pick<BucketFile, 'sha' | 'path' | 'kind' | 'size'> }) {
  const thumb = useThumb(creds, file);
  if (thumb) return <img className={thumb.small ? 'picture small' : 'picture'} src={thumb.url} alt="" draggable={false} />;
  return (
    <span className={`tile k-${file.kind}`} aria-hidden="true">
      {file.kind === 'font' ? 'Ag' : <Icon name={file.kind === 'video' ? 'play' : file.kind} />}
    </span>
  );
}
