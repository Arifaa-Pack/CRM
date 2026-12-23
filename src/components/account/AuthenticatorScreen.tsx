"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { confirmAuthenticator, startAuthenticatorSetup } from "@/lib/api/admin";
import { hasAuthenticator } from "@/lib/api/client";
import { FormCard, TextInput } from "@/components/forms";
import { Button, LoadingState, PageHeader } from "@/components/ui";

type Setup = { secret: string; otpauth_uri: string };

/**
 * D26: a new authenticator key; it switches on with the first code. Since 17 Dec (#333) the emailed code signs in with
 * the same rights, but only an authenticator sign-in can replace a working authenticator.
 * Team (24 Dec): its own page, not a card opened inside My account.
 */
export function AuthenticatorScreen() {
  const router = useRouter();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [code, setCode] = useState("");
  const hasStarted = useRef(false);
  // Once the app is set up, the same steps replace it (a new phone), so the page says so.
  const isSetUp = hasAuthenticator();
  const title = isSetUp ? "Replace authenticator app" : "Set up authenticator app";

  const start = () => {
    setHasFailed(false);
    void startAuthenticatorSetup().then((result) => (result ? setSetup(result) : setHasFailed(true)));
  };
  // A new key once, when the page opens (the ref stops a second key in development's double run).
  useEffect(() => {
    if (hasStarted.current) return;
    hasStarted.current = true;
    start();
  }, []);

  const backToAccount = () => router.push("/account");

  return (
    <>
      <Link href="/account" className="press glass mb-4 inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium shadow-sm hover-white">
        <ArrowLeft className="size-4" /> My account
      </Link>
      <PageHeader title={title} />
      {hasFailed ? (
        <Button variant="secondary" onClick={start}>
          Try again
        </Button>
      ) : !setup ? (
        <LoadingState />
      ) : (
        <FormCard title={title} submitLabel="Turn on" canSubmit={code.length >= 6} onCancel={backToAccount} onSubmit={() => void confirmAuthenticator(code).then((result) => result !== undefined && backToAccount())}>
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
      )}
    </>
  );
}
