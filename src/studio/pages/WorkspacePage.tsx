/**
 * /contracts/:projectId opens a pinned repository; /workspace/:projectId opens
 * a project saved in this browser. Both render the same view, keyed by the
 * project's identity so a fork on first edit keeps the same instance.
 */

import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Boxes, FolderX } from 'lucide-react';
import { ButtonLink, EmptyState } from '../ui';
import { useWorkspaceModel } from '../workspace/model';
import { forkOrigins } from '../workspace/session';
import { WorkspaceView } from '../workspace/WorkspaceView';

export default function WorkspacePage({ kind }: { kind: 'catalog' | 'saved' }) {
  const { projectId = '' } = useParams();
  const model = useWorkspaceModel(kind, projectId);
  const identity = forkOrigins.get(projectId) ?? `${kind}:${projectId}`;

  useEffect(() => {
    if (model) document.title = `${model.title} - Smart Contract Playground`;
  }, [model]);

  if (!model) {
    return (
      <div className="grid h-full place-items-center p-6">
        <EmptyState
          icon={kind === 'catalog' ? <Boxes className="h-5 w-5" /> : <FolderX className="h-5 w-5" />}
          title={kind === 'catalog' ? 'No repository by that name' : 'This project is not in this browser'}
          body={
            kind === 'catalog'
              ? 'The contracts catalog lists every repository you can open.'
              : 'Projects are saved in the browser that created them. Open it there, or start from a repository in the catalog.'
          }
          action={
            <ButtonLink to="/contracts" variant="primary">
              Browse contracts
            </ButtonLink>
          }
        />
      </div>
    );
  }

  return <WorkspaceView key={identity} model={model} identity={identity} />;
}
