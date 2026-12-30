import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import { CrashScreen } from './components/crash-screen';
import { Loading, Message } from './components/message';
import { EditRecordScreen } from './screens/edit-record';
import { FormEditorScreen } from './screens/form-editor';
import { HomeScreen } from './screens/home';
import { NewRecordScreen } from './screens/new-record';
import { ProjectLayout } from './screens/project-layout';
import { NoRecordChosen, RecordScreen } from './screens/record';
import { ReviewScreen } from './screens/review';
import { ShareScreen } from './screens/share';

// Loaded when opened, so the first page and the app itself stay small.
const DemoScreen = lazy(() => import('./demo/demo-screen'));
const LabScreen = lazy(() => import('./lab/lab-screen'));

export function App() {
  return (
    <CrashScreen>
      <Suspense
        fallback={
          <main className="page">
            <Loading what="this page" />
          </main>
        }
      >
        <Screens />
      </Suspense>
    </CrashScreen>
  );
}

function Screens() {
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
