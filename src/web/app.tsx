import { Route, Routes } from 'react-router';
import { Message } from './components/message';
import { DemoScreen } from './demo/demo-screen';
import { EditRecordScreen } from './screens/edit-record';
import { FormEditorScreen } from './screens/form-editor';
import { LabScreen } from './lab/lab-screen';
import { HomeScreen } from './screens/home';
import { NewRecordScreen } from './screens/new-record';
import { ProjectLayout } from './screens/project-layout';
import { NoRecordChosen, RecordScreen } from './screens/record';
import { ReviewScreen } from './screens/review';
import { ShareScreen } from './screens/share';

export function App() {
  return (
    <Routes>
      <Route index element={<HomeScreen />} />
      <Route path="demo" element={<DemoScreen />} />
      <Route path="lab" element={<LabScreen />} />
      <Route path="p/:projectId" element={<ProjectLayout />}>
        <Route index element={<NoRecordChosen />} />
        <Route path="new" element={<NewRecordScreen />} />
        <Route path="records/:recordId" element={<RecordScreen />} />
        <Route path="records/:recordId/edit" element={<EditRecordScreen />} />
        <Route path="form" element={<FormEditorScreen />} />
        <Route path="review" element={<ReviewScreen />} />
        <Route path="share" element={<ShareScreen />} />
      </Route>
      <Route
        path="*"
        element={
          <main className="page">
            <Message title="This page does not exist" link={{ to: '/', label: 'Go to the start' }}>
              Check the address, or start again from the first page.
            </Message>
          </main>
        }
      />
    </Routes>
  );
}
