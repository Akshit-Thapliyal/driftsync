import { useNavigate, useParams } from 'react-router';
import { RecordForm } from '../components/record-form';
import { readPerson } from '../memberships';
import { useProject } from '../project-data';
import { RecordNotHere } from './record';

export function EditRecordScreen() {
  const { recordId = '' } = useParams();
  const { form, membership, records, session } = useProject();
  const navigate = useNavigate();
  const record = records.find((candidate) => candidate.recordId === recordId);
  const back = `/p/${membership.projectId}/records/${recordId}`;
  if (!record) return <RecordNotHere />;

  return (
    <>
      <header className="detail-head">
        <h1>Edit {record.title}</h1>
        <span className="mono">Form v{form.version}</span>
      </header>
      <RecordForm
        key={recordId}
        form={form}
        answers={record.answers}
        saveLabel="Save changes"
        onSave={async (changes, formVersion) => {
          await session.save({ recordId, formVersion, changes, author: readPerson() });
          await navigate(back);
        }}
        onCancel={() => void navigate(back)}
      />
    </>
  );
}
