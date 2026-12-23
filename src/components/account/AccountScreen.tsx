"use client";

import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { changeMyPassword, confirmAuthenticator, setAvailability, startAuthenticatorSetup, telegramAlertLink, useBackups } from "@/lib/api/admin";
import { MIN_PASSWORD_LENGTH } from "@/lib/api/auth";
import { hasAuthenticator } from "@/lib/api/client";
import { personName } from "@/lib/format";
import { useSession } from "@/store/session";
import { ROLE_LABEL } from "@/config/roles";
import { FormCard, Select, TextInput } from "@/components/forms";
import { PushAlerts } from "@/components/account/PushAlerts";
import { Button, LoadingState, PageHeader, Section } from "@/components/ui";

/** Changing the password ends every other session. */
function PasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  if (!isOpen) return <Button variant="secondary" onClick={() => setIsOpen(true)}>Change password</Button>;
  const close = () => {
    setIsOpen(false);
    setCurrent("");
    setNext("");
  };
  return (
    <FormCard title="Change password" submitLabel="Change password" canSubmit={current !== "" && next.length >= MIN_PASSWORD_LENGTH} onCancel={close} onSubmit={() => void changeMyPassword(current, next).then((result) => result !== undefined && close())}>
      <p className="text-sm text-neutral-600">This signs you out on your other devices.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextInput label="Current password" type="password" autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} />
        <TextInput label={`New password (at least ${MIN_PASSWORD_LENGTH} characters)`} type="password" autoComplete="new-password" value={next} onChange={(event) => setNext(event.target.value)} />
      </div>
    </FormCard>
  );
}

/**
 * D26: a new authenticator key; it switches on with the first code. Since 17 Dec (#333) the emailed code signs in with
 * the same rights, but only an authenticator sign-in can replace a working authenticator.
 */
function AuthenticatorSetup() {
  const [setup, setSetup] = useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [code, setCode] = useState("");
  // Once the app is set up, the same steps replace it (a new phone), so the button says so.
  const isSetUp = hasAuthenticator();
  const title = isSetUp ? "Replace authenticator app" : "Set up authenticator app";
  if (!setup) return <Button variant="secondary" onClick={() => void startAuthenticatorSetup().then((result) => result && setSetup(result))}>{title}</Button>;
  return (
    <FormCard title={title} submitLabel="Turn on" canSubmit={code.length >= 6} onCancel={() => setSetup(null)} onSubmit={() => void confirmAuthenticator(code).then((result) => result !== undefined && setSetup(null))}>
      <p className="text-sm text-neutral-600">Scan this QR code with Google Authenticator or Microsoft Authenticator, then type the 6-digit code it shows.{isSetUp && " The app you use now stops working once you turn this on."}</p>
      {/* CRM_API.md §3: otpauth_uri is shown as a QR code to scan (white margin so phone cameras read it). */}
      <div className="inline-block rounded-2xl bg-white p-3 ring-1 ring-black/5">
        <QRCodeSVG value={setup.otpauth_uri} size={176} marginSize={1} title="Authenticator QR code" />
      </div>
      <p className="text-xs text-neutral-500">Can&apos;t scan? Add the account by entering this key:</p>
      <p className="rounded-2xl bg-black/[0.04] px-4 py-3 font-mono text-sm tracking-wider break-all select-all">{setup.secret}</p>
      <a href={setup.otpauth_uri} className="inline-block text-xs text-neutral-500 underline-offset-2 hover:text-black hover:underline">
        Open in the authenticator app (on this phone)
      </a>
      <TextInput label="6-digit code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} minLength={6} maxLength={6} />
    </FormCard>
  );
}

/** §9.3 away / holiday: the backup covers this person's deals meanwhile. */
function Availability({ userId, isAway }: { userId: string; isAway: boolean }) {
  // 2.5 (19 Dec): the backup list every role may read (GET /v1/users/backups), not the staff list (managers only)
  const { data: colleagues } = useBackups();
  const [backupId, setBackupId] = useState("");
  const backups = colleagues?.filter((member) => member.id !== userId) ?? [];

  if (isAway) return <Button onClick={() => void setAvailability(userId, false, null)}>I&apos;m back</Button>;
  return (
    <div className="flex flex-wrap items-end gap-2">
      {backups.length > 0 && (
        <Select label="Who covers" value={backupId} onChange={(event) => setBackupId(event.target.value)} options={[{ value: "", label: "Choose later" }, ...backups.map((member) => ({ value: member.id, label: personName(member.full_name) }))]} className="w-56" />
      )}
      <Button variant="secondary" onClick={() => void setAvailability(userId, true, backupId || null)}>
        I&apos;m away
      </Button>
    </div>
  );
}

/** #149 (16 Dec): staff alerts on Telegram, from the company bot. The link opens Telegram; Start links the account. */
function TelegramAlerts({ isLinked }: { isLinked: boolean }) {
  const [link, setLink] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <p className="text-sm text-neutral-600">
        {isLinked ? "Your alerts also come on Telegram." : "Get your alerts on Telegram too: open the link and press Start in Telegram."}
      </p>
      <Button
        variant="secondary"
        onClick={() =>
          void telegramAlertLink().then((result) => {
            if (!result) return;
            setLink(result.url);
            window.open(result.url, "_blank", "noopener");
          })
        }
      >
        {isLinked ? "Link Telegram again" : "Get alerts on Telegram"}
      </Button>
      {link && (
        <p className="text-xs text-neutral-500">
          Telegram did not open?{" "}
          <a href={link} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-black">
            Open the link
          </a>{" "}
          (it works for 24 hours).
        </p>
      )}
    </div>
  );
}

/** The signed-in person's own account: password, authenticator, away, alerts. */
export function AccountScreen() {
  const { user, role } = useSession();
  if (!user) return <LoadingState />;
  return (
    // The full width, with the same side space as Overview and every other page (usability review, 18 Dec).
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={personName(user.full_name)} subtitle={`${ROLE_LABEL[role]} · ${user.email}`} />
      <Section title="Sign-in" index={1}>
        <div className="flex flex-wrap items-start gap-3">
          <PasswordForm />
          <AuthenticatorSetup />
        </div>
      </Section>
      <Section title={user.is_away ? "You're away" : "Availability"} index={2}>
        <Availability userId={user.id} isAway={user.is_away} />
      </Section>
      <Section title="Alerts on this device" index={3}>
        <PushAlerts />
      </Section>
      <Section title="Alerts on Telegram" index={4}>
        <TelegramAlerts isLinked={user.telegram_linked} />
      </Section>
    </div>
  );
}
