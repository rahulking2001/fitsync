import { getDocs } from 'firebase/firestore';
import { Download, LogOut } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { errorMessage } from '../auth/errors';
import { DeleteAccount } from '../components/DeleteAccount';
import { PreferenceFields } from '../components/PreferenceFields';
import { Avatar, onSubmit } from '../components/ui';
import { useApp } from '../data/AppData';
import { daysRef, updateProfileFields } from '../data/store';
import { AVATAR_COLORS } from '../lib/model';

/** Shrinks a chosen picture to a small square, stored with the profile (no file storage needed). */
async function toAvatar(file: File) {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 160;
  canvas.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 160, 160);
  return canvas.toDataURL('image/jpeg', 0.8);
}

export function SettingsPage() {
  const { uid, profile, goals, avatar, trackers, run, setNotice } = useApp();
  const { user, logOut, resetPassword } = useAuth();
  const [draft, setDraft] = useState({ displayName: profile.displayName, preferences: profile.preferences });

  async function exportData() {
    try {
      const all = await getDocs(daysRef(uid));
      const data = { profile, trackers, days: all.docs.map((d) => ({ ...d.data(), updatedAt: undefined })) };
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      link.download = 'fitsync-data.json';
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }

  return (
    <>
      <header className="page-head"><h1>Settings</h1></header>
      <div className="card-grid">
        <section className="card">
          <h2>Profile</h2>
          <div className="row">
            <Avatar name={profile.displayName} avatar={avatar} size={64} />
            <label>Picture
              <input type="file" accept="image/*" onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) toAvatar(file).then((photo) => run(updateProfileFields(uid, { avatar: { ...avatar, photo } })), () => setNotice('That file is not a picture this browser can read.'));
              }} />
            </label>
          </div>
          <div className="chips" role="group" aria-label="Avatar colour">
            {AVATAR_COLORS.map((color) => <button type="button" key={color} className="swatch" style={{ background: color }} aria-label={`Colour ${color}`} aria-pressed={!avatar.photo && avatar.color === color} onClick={() => run(updateProfileFields(uid, { avatar: { color, photo: '' } }))} />)}
          </div>
          <form onSubmit={onSubmit(() => { run(updateProfileFields(uid, { displayName: draft.displayName.trim(), preferences: draft.preferences })); setNotice('Profile saved.'); })}>
            <PreferenceFields value={draft} onChange={setDraft} />
            <button type="submit">Save profile</button>
          </form>
        </section>
        <section className="card">
          <h2>Personal goals</h2>
          <form key={JSON.stringify(goals)} onSubmit={onSubmit((v) => {
            run(updateProfileFields(uid, { goals: { steps: Number(v.steps), sleepMin: Math.round(Number(v.sleep) * 60), protein: Number(v.protein), workouts: Number(v.workouts) } }));
            setNotice('Goals saved.');
          })}>
            <label>Daily steps<input name="steps" type="number" min="0" max="100000" required defaultValue={goals.steps} /></label>
            <label>Sleep (hours)<input name="sleep" type="number" min="0" max="24" step="0.25" required defaultValue={goals.sleepMin / 60} /></label>
            <label>Protein (g a day, 0 for none)<input name="protein" type="number" min="0" max="500" required defaultValue={goals.protein} /></label>
            <label>Workouts a week<input name="workouts" type="number" min="0" max="14" required defaultValue={goals.workouts} /></label>
            <button type="submit">Save goals</button>
          </form>
        </section>
        <section className="card">
          <h2>Account</h2>
          <p className="muted">Signed in as {user!.email}</p>
          <div className="chips">
            <button type="button" className="secondary" onClick={() => void resetPassword(user!.email!).then(() => setNotice('Password reset email sent.'), (e) => setNotice(errorMessage(e)))}>Change password by email</button>
            <button type="button" className="secondary" onClick={() => void exportData()}><Download />Export my data</button>
            <button type="button" className="secondary" onClick={() => void logOut()}><LogOut />Sign out</button>
          </div>
        </section>
      </div>
      <DeleteAccount />
    </>
  );
}
