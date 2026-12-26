import { useEffect, useState } from 'react';
import { Header } from './Header';
import { applyLight } from './light';
import { Planner } from './Planner';
import { SiteDialog } from './SiteDialog';
import { SiteForm } from './SiteForm';
import { useSettings } from './settings';

export function App() {
  const [settings, update] = useSettings();
  const [editing, setEditing] = useState(false);
  const { site, goal, redLight, gear } = settings;

  useEffect(() => applyLight(redLight), [redLight]);

  return (
    <>
      <Header
        site={site} goal={goal} redLight={redLight}
        onGoal={(next) => update({ goal: next })}
        onRedLight={() => update({ redLight: !redLight })}
        onEditSite={() => setEditing(true)}
      />
      {site ? (
        <Planner key={`${site.lat},${site.lon}`} site={site} goal={goal} gear={gear} onGear={(next) => update({ gear: next })} />
      ) : (
        <main className="welcome">
          <h1>Know when to go out, and where to look.</h1>
          <p className="lede">
            Nightwatch weighs cloud, haze, moonlight and darkness for your spot, picks the best hours, and shows what will be up.
          </p>
          <SiteForm site={null} onSave={(next) => update({ site: next })} />
          <p className="fine">No account and no tracking. Your settings stay in this browser.</p>
        </main>
      )}
      {editing && (
        <SiteDialog
          site={site} onClose={() => setEditing(false)}
          onSave={(next) => { update({ site: next }); setEditing(false); }}
        />
      )}
    </>
  );
}
