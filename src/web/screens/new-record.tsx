import { useNavigate } from 'react-router';
import { RecordForm } from '../components/record-form';
import { readPerson } from '../memberships';
import { useProject } from '../project-data';

export function NewRecordScreen() {
  const { form, membership, session } = useProject();
  const navigate = useNavigate();
  const base = `/p/${membership.projectId}`;

  return (
    <>
      <header className="detail-head">
        <h1>New inspection</h1>
        <span className="mono">Form v{form.version}</span>
      </header>
      <RecordForm
        form={form}
        answers={[]}
        saveLabel="Save inspection"
        onSave={async (changes, formVersion) => {
          const recordId = crypto.randomUUID();
          await session.save({ recordId, formVersion, changes, author: readPerson() });
          await navigate(`${base}/records/${recordId}`);
        }}
        onCancel={() => void navigate(base)}
      />
    </>
  );
}
