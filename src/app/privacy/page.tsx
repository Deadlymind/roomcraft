import { DesignNote } from "@/design/DesignSwitch";
import { metaOf } from "../meta";
import { SavedRooms } from "./SavedRooms";
import "./privacy.css";

export const metadata = metaOf("/privacy/", "Privacy", "RoomCraft keeps your rooms in this browser. See what is stored here, clear it, and read what leaves your device and when.");

export default function Page() {
  return (
    <article className="privacy">
      <header>
        <h1>Your rooms stay on this device</h1>
        <p>RoomCraft has no account and no server that keeps your work. What you draw is calculated, shown and stored in this browser.</p>
      </header>
      <div className="privacy-plan">
        <section className="privacy-room" aria-labelledby="kept-title">
          <h2 id="kept-title">Kept in this browser</h2>
          <SavedRooms />
          <p>It also remembers your language, whether you like it light or dark, your city for the sun, the units and the paper you chose, and it keeps the pages themselves, so that they open without a connection. The settings of your browser clear all of that together, under the data of this site.</p>
          {/* A door in the wall, as on every plan: this is the way out. */}
          <svg className="way-out" width="104" height="90" viewBox="0 0 104 90" aria-hidden="true">
            <path className="gap" d="M0 2H14V88H0z" />
            <path className="arc" d="M100 2A86 86 0 0 1 14 88" />
            <path className="leaf" d="M14 2H100" />
          </svg>
        </section>
        <section className="privacy-out" aria-labelledby="out-title">
          <h2 id="out-title">What goes out of the door</h2>
          <dl>
            <div>
              <dt>A link, when you copy one</dt>
              <dd>It carries the whole room in the part after the #. Browsers don’t send that part to any server, but whoever has the link can open the room.</dd>
            </div>
            <div>
              <dt>A file, when you send it to another app</dt>
              <dd>It goes to a second Loadout app in a new tab and never leaves the browser on the way.</dd>
            </div>
            <div>
              <dt>The address of the page you open</dt>
              <dd>As on every website, the server sees your IP address and which page you open. It never sees a room.</dd>
            </div>
          </dl>
          <p>Nothing else leaves. There is no advertising, and nobody counts visitors. The nearest city for the sun is guessed from the time zone of your device, and nobody asks for your location.</p>
          <DesignNote />
        </section>
      </div>
    </article>
  );
}
