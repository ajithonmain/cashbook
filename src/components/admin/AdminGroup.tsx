import { useEffect, useState } from "react";
import { fetchIsAdmin } from "../../lib/admin";
import { Group, PillButton, Row } from "../ui/ListGroup";
import InvitesSheet from "./InvitesSheet";

/** Settings group that exists only for admins. The server enforces access; this is just visibility. */
export default function AdminGroup() {
  const [admin, setAdmin] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (admin) return;
    let active = true;
    function check() {
      if (document.visibilityState !== "visible") return;
      fetchIsAdmin()
        .then((value) => active && setAdmin(value))
        .catch(() => {
          // Offline: checked again when the app is next shown or comes online.
        });
    }
    check();
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [admin]);

  if (!admin) return null;

  return (
    <>
      <Group label="Admin">
        <Row
          title="Invites"
          sub="Create codes and see who joined"
          right={<PillButton onClick={() => setOpen(true)}>Manage</PillButton>}
        />
      </Group>
      {open && <InvitesSheet onClose={() => setOpen(false)} />}
    </>
  );
}
