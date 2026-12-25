import type { KindTotal } from '../data/files';
import { formatSize } from '../data/format';
import { KIND_NAMES } from '../data/kinds';
import type { Kind } from '../data/kinds';
import { BUCKET_CAUTION, BUCKET_LIMIT } from '../data/links';
import { Icon } from '../ui/Icon';

interface KindBlocksProps {
  totals: KindTotal[];
  size: number;
  selected: Kind | null;
  onSelect: (kind: Kind | null) => void;
}

/** One block for each kind of file. A wider block takes more space, down to a size its name fits in. */
export function KindBlocks({ totals, size, selected, onSelect }: KindBlocksProps) {
  return (
    <div className={`kinds ${selected ? 'filtered' : ''}`} role="group" aria-label="Show one kind of file">
      {totals.map((total) => (
        <button
          key={total.kind}
          type="button"
          className={`kind k-${total.kind}`}
          style={{ flexGrow: Math.max(8, (total.size / (size || 1)) * 100) }}
          aria-pressed={selected === total.kind}
          onClick={() => onSelect(selected === total.kind ? null : total.kind)}
        >
          <span>{KIND_NAMES[total.kind]}</span>
          <b>{total.count.toLocaleString()}</b>
          <span className="hidden"> files, {formatSize(total.size)}</span>
          <Icon name={total.kind} />
        </button>
      ))}
    </div>
  );
}

/** How full the bucket is. jsDelivr's own documents give two limits, so it warns from the lower one. */
export function UsageLine({ size, truncated }: { size: number; truncated: boolean }) {
  const used = `${formatSize(size)} used of ${formatSize(BUCKET_LIMIT)}.`;
  if (truncated) return <p className="usage say">This bucket is so large that GitHub lists only part of it. Open a folder to load the rest of that folder.</p>;
  if (size > BUCKET_LIMIT) return <p className="usage say"><b>{used}</b> That's over jsDelivr's limit, so links may stop working.</p>;
  if (size > BUCKET_CAUTION) return <p className="usage say"><b>{used}</b> jsDelivr's documents disagree on the limit. One says 50 MB, so links could stop working before 150.</p>;
  return <p className="usage quiet">{used}</p>;
}
