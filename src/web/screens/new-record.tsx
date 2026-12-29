import { useNavigate } from 'react-router';
import { RecordForm } from '../components/record-form';
import { useProject } from '../project-data';

const nothing = new Map();

export function NewRecordScreen() {
  const { form, membership, createRecord } = useProject();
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
        start={nothing}
        saveLabel="Save inspection"
        onSave={async (answers) => {
          const recordId = await createRecord(answers);
          await navigate(`${base}/records/${recordId}`);
        }}
        onCancel={() => void navigate(base)}
      />
    </>
  );
}
