import { usePageTitle } from '../page-title';
import { useNavigate } from 'react-router';
import { RecordForm } from '../components/record-form';
import { useProject } from '../project-data';

export function NewRecordScreen() {
  const { form, membership, person, session } = useProject();
  const navigate = useNavigate();
  const base = `/p/${membership.projectId}`;
  usePageTitle('New inspection');

  return (
    <>
      <header className="detail-head">
        <h1>New inspection</h1>
        <span className="mono">Form v{form.version}</span>
      </header>
      <RecordForm
        form={form}
        answers={[]}
        draftName={`${membership.projectId}.new`}
        saveLabel="Save inspection"
        onSave={async (changes, formVersion) => {
          const recordId = crypto.randomUUID();
          await session.save({ recordId, formVersion, changes, author: person });
          await navigate(`${base}/records/${recordId}`);
        }}
        onCancel={() => void navigate(base)}
      />
    </>
  );
}
