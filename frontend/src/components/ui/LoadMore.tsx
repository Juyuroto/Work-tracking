import { errorMessage } from '@/lib/api/errors';
import Button from './Button';
import Notice from './Notice';

interface LoadMoreProps {
  hasNextPage: boolean;
  isFetching: boolean;
  error: unknown;
  onLoadMore: () => void;
}

export default function LoadMore({ hasNextPage, isFetching, error, onLoadMore }: LoadMoreProps) {
  return (
    <>
      {error ? <Notice tone="danger">{errorMessage(error)}</Notice> : null}
      {hasNextPage && (
        <div>
          <Button onClick={onLoadMore} icon="ChevronDown" block pending={isFetching} pendingLabel="Chargement…">
            Charger plus
          </Button>
        </div>
      )}
    </>
  );
}
