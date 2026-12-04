"use client";

import { FlaskConical, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const profiles = [
  {
    id: "main10",
    title: "A · 10 foods",
    badge: "Validated default",
    description: "The ten Vietnamese dishes evaluated for the thesis.",
    icon: ShieldCheck,
  },
  {
    id: "main15-preview",
    title: "B · 15 foods",
    badge: "Experimental",
    description:
      "Adds fried rice, ramen, corn on the cob, edamame, and churros.",
    icon: FlaskConical,
  },
] as const;

type Profile = (typeof profiles)[number];

async function readProfile(response: Response) {
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      result?.message ?? "Could not contact the recognition service.",
    );
  }
  const profile = profiles.find((item) => item.id === result?.release_profile);
  if (!profile)
    throw new Error("The backend returned an unknown recognition mode.");
  return profile;
}

export default function FoodRecognitionPage() {
  const [active, setActive] = useState<Profile | null>(null);
  const [selected, setSelected] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [refresh, setRefresh] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const switchInFlight = useRef(false);

  useEffect(() => {
    const request = new AbortController();
    fetch("/api/food-recognition/profile", {
      cache: "no-store",
      signal: request.signal,
    })
      .then(readProfile)
      .then((profile) => {
        if (request.signal.aborted) return;
        setActive(profile);
        setSelected(profile);
      })
      .catch((reason) => {
        if (request.signal.aborted) return;
        setActive(null);
        setSelected(null);
        setError(
          reason instanceof Error
            ? reason.message
            : "Could not load the active mode.",
        );
      })
      .finally(() => {
        if (!request.signal.aborted) setLoading(false);
      });
    return () => request.abort();
  }, [refresh]);

  function refreshStatus() {
    setLoading(true);
    setError(undefined);
    setNotice(undefined);
    setRefresh((previous) => previous + 1);
  }

  async function switchProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || selected.id === active?.id || switchInFlight.current)
      return;
    switchInFlight.current = true;
    dialog.current?.close();
    setSaving(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const response = await fetch("/api/food-recognition/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ release_profile: selected.id }),
      });
      const profile = await readProfile(response);
      if (profile.id !== selected.id) {
        throw new Error(
          "The backend did not confirm the requested mode. Refresh the current mode.",
        );
      }
      setActive(profile);
      setNotice(`${profile.title} is now active.`);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not change the recognition mode.",
      );
    } finally {
      switchInFlight.current = false;
      setSaving(false);
    }
  }

  const busy = loading || saving;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold">Food Recognition</h1>
        <p className="mt-1 text-base-content/70">
          Choose the catalogue used for food photo suggestions.
        </p>
      </header>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="alert alert-success" role="status">
          <span>{notice}</span>
        </div>
      )}

      <section className="card bg-base-100 shadow-sm">
        <div className="card-body gap-5">
          <fieldset disabled={busy || !active}>
            <legend className="text-lg font-semibold">Recognition mode</legend>
            <div className="mt-3 grid gap-4 lg:grid-cols-2">
              {profiles.map((profile) => {
                const Icon = profile.icon;
                const isSelected = selected?.id === profile.id;
                const isActive = active?.id === profile.id;

                return (
                  <label
                    key={profile.id}
                    className={`flex cursor-pointer flex-col gap-3 rounded-xl border p-4 transition-colors focus-within:ring-2 focus-within:ring-primary ${
                      isSelected
                        ? "border-[#2d8b6e] bg-[#E8F5F1]"
                        : "border-base-300 hover:bg-base-200"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <Icon
                        className="size-5 text-primary"
                        aria-hidden="true"
                      />
                      <input
                        className="radio radio-primary radio-sm"
                        type="radio"
                        name="recognition-profile"
                        checked={isSelected}
                        onChange={() => setSelected(profile)}
                        aria-labelledby={`title-${profile.id}`}
                        aria-describedby={`description-${profile.id}`}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        id={`title-${profile.id}`}
                        className="font-semibold"
                      >
                        {profile.title}
                      </span>
                      <span
                        className={
                          profile.id === "main10"
                            ? "badge badge-success badge-soft"
                            : "badge badge-warning badge-soft"
                        }
                      >
                        {profile.badge}
                      </span>
                      {isActive && (
                        <span className="badge badge-outline">Active</span>
                      )}
                    </div>
                    <span
                      id={`description-${profile.id}`}
                      className="text-sm text-base-content/75"
                    >
                      {profile.description}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-base-300 pt-4">
            <p className="text-sm text-base-content/75" role="status">
              {loading ? (
                "Checking the active mode…"
              ) : active ? (
                <>
                  Active mode <strong>{active.title}</strong>
                </>
              ) : (
                "Active mode unavailable"
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                className="btn btn-ghost"
                type="button"
                disabled={busy}
                onClick={refreshStatus}
              >
                Refresh status
              </button>
              <button
                className="btn btn-primary"
                type="button"
                disabled={
                  busy || !active || !selected || selected.id === active.id
                }
                onClick={() => dialog.current?.showModal()}
              >
                {busy && (
                  <span
                    className="loading loading-spinner loading-sm"
                    aria-hidden="true"
                  />
                )}
                {saving ? "Switching mode…" : "Switch mode"}
              </button>
            </div>
          </div>
        </div>
      </section>

      <dialog ref={dialog} className="modal" aria-labelledby="switch-title">
        <div className="modal-box">
          <h2 id="switch-title" className="text-lg font-semibold">
            Switch to {selected?.title}?
          </h2>
          <p className="mt-2 text-sm text-base-content/75">
            {selected?.id === "main15-preview"
              ? "The 15-food mode is experimental and can make more wrong suggestions."
              : "This selects the validated ten-food catalogue."}
          </p>
          <form onSubmit={switchProfile} className="modal-action">
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
            <button className="btn btn-primary" type="submit">
              Confirm switch
            </button>
          </form>
        </div>
      </dialog>
    </div>
  );
}
