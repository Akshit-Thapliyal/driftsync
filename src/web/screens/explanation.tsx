import { Link } from 'react-router';
import { ChoicePicture } from '../drawings/choice-picture';
import { MeetingRibbons } from '../drawings/meeting-ribbons';

/** What DriftSync does, for someone who has never heard of it. */
export function Explanation() {
  return (
    <div className="page explanation">
      <section className="explain-row" aria-labelledby="disagree-title">
        <div>
          <h2 id="disagree-title">Two people, one fire exit, no signal</h2>
          <p>
            Asha writes “Clear”. Ravi, one floor down, writes “Blocked”. Neither can see the other’s
            answer. Many apps keep whichever arrives last. DriftSync keeps both and asks head office
            to decide.
          </p>
        </div>
        <div className="explain-picture" aria-hidden="true">
          <div className="explain-pair">
            <ChoicePicture value="clear" />
            <ChoicePicture value="blocked" />
          </div>
          <MeetingRibbons count={2} />
          <p className="explain-meet">Both answers are kept</p>
        </div>
      </section>

      <section className="explain-row" aria-labelledby="change-title">
        <div>
          <h2 id="change-title">The form changed while they were away</h2>
          <p>
            Head office splits “Site contact” into two questions. Answers written on the old form
            still arrive, move to the right place, and stay readable. When DriftSync is not sure, it
            asks instead of guessing.
          </p>
        </div>
        <dl className="explain-change" aria-hidden="true">
          <div>
            <dt>Site contact</dt>
            <dd>Meera Rao</dd>
          </div>
          <div>
            <dt>First name</dt>
            <dd>Meera</dd>
          </div>
          <div>
            <dt>Last name</dt>
            <dd>Rao</dd>
          </div>
        </dl>
      </section>

      <section className="explain-lab" aria-labelledby="lab-title">
        <div>
          <h2 id="lab-title">Don’t take our word for it</h2>
          <p>
            The failure lab plays hundreds of bad days in your browser: crashes, lost messages and
            wrong clocks. Swap in a sync method with a known mistake and watch it get caught.
          </p>
        </div>
        <Link className="button" to="/lab">
          Open the failure lab
        </Link>
      </section>

      <p className="soft measure">
        DriftSync is for teams who inspect buildings: head office writes the form, and inspectors
        fill it in on site. It is a student project with invented examples.{' '}
        <a href="https://github.com/Akshit-Thapliyal/driftsync">Read the code on GitHub</a>.
      </p>
    </div>
  );
}
