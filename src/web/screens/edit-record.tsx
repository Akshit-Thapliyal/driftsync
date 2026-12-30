import { usePageTitle } from '../page-title';
import { useNavigate, useParams } from 'react-router';
import { RecordForm } from '../components/record-form';
import { useProject } from '../project-data';
import { RecordNotHere } from './record';

export function EditRecordScreen() {
  const { recordId = '' } = useParams();
  const { form, membership, person, records, session } = useProject();
  const navigate = useNavigate();
  const record = records.find((candidate) => candidate.recordId === recordId);
  const back = `/p/${membership.projectId}/records/${recordId}`;
  usePageTitle(`Edit ${record?.title ?? 'inspection'}`);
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
        draftName={`${membership.projectId}.${recordId}`}
        saveLabel="Save changes"
        onSave={async (changes, formVersion) => {
          await session.save({ recordId, formVersion, changes, author: person });
          await navigate(back);
        }}
        onCancel={() => void navigate(back)}
      />
    </>
  );
}
